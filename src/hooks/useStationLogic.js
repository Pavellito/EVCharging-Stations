import { useState, useEffect } from "react";
import { doc, updateDoc, addDoc, collection, getDoc, runTransaction } from "firebase/firestore";
import { db } from "../firebase";
import { notifyTeams, sendTeamsDM } from "../utils/teams";
import { sendPushToUser } from "../utils/push";
import { haptic } from "../utils/haptics";
import { writeInboxItem } from "../utils/inbox";

export const useStationLogic = (station, user) => {
  const userName = user?.name || "";

  // Firestore-backed station state (stays in sync via parent onSnapshot)
  const [status,           setStatus]           = useState(station.status);
  const [expectedDuration, setExpectedDuration] = useState(station.duration || 0);
  const [timestamp,        setTimestamp]         = useState(station.timestamp || null);
  const [booking,          setBooking]           = useState(station.booking || null);
  const [waitingList,      setWaitingList]       = useState(station.waitingList || []);
  const [bookings,         setBookings]          = useState(station.bookings || []);

  // Timer / UI state
  const [elapsed,             setElapsed]             = useState(0);
  const [countdown,           setCountdown]           = useState(null);
  const [joinedDuration,      setJoinedDuration]      = useState(0);
  const [lastOverdueAt,       setLastOverdueAt]       = useState(0);
  const [audioEnabled,        setAudioEnabled]        = useState(
    () => localStorage.getItem("audio") !== "false"
  );

  // Keep local state in sync when Firestore snapshot changes
  useEffect(() => { setStatus(station.status); },           [station.status]);
  useEffect(() => { setExpectedDuration(station.duration || 0); }, [station.duration]);
  useEffect(() => { setTimestamp(station.timestamp || null); }, [station.timestamp]);
  useEffect(() => { setBooking(station.booking || null); },  [station.booking]);
  useEffect(() => { setWaitingList(station.waitingList || []); }, [station.waitingList]);
  useEffect(() => { setBookings(station.bookings || []); }, [station.bookings]);

  // ── 1. Elapsed timer ─────────────────────────────────────────────────────
  useEffect(() => {
    if (status !== "Occupied" || !timestamp) { setElapsed(0); return; }
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - timestamp) / 1000)), 1000);
    return () => clearInterval(id);
  }, [status, timestamp]);

  // ── 2. Smart notifications (Coming Soon + Time's Up) ─────────────────────
  useEffect(() => {
    if (status !== "Occupied" || !timestamp || !expectedDuration) return;

    const id = setInterval(async () => {
      const now            = Date.now();
      const elapsedSec     = (now - timestamp) / 1000;
      const totalSec       = expectedDuration * 60;
      const remainingSec   = totalSec - elapsedSec;

      // A. Coming Soon — 5 min warning to next person in queue
      if (remainingSec <= 300 && remainingSec > 0 && waitingList.length > 0 && !station.comingSoonNotified) {
        const nextUser = waitingList[0];
        const msg      = `⚡ Station ${station.name} frees up in ~5 minutes. You're next, ${nextUser.name}!`;

        notifyTeams({ stationId: station.id, status: "ComingSoon", user: nextUser.name, duration: 0, message: msg });
        sendPushToUser({ db, userName: nextUser.name, title: "Get Ready! ⚡", body: `${station.name} frees up in 5 mins. You're next!` });
        sendTeamsDM({ db, userName: nextUser.name, title: "Get Ready! ⚡", message: `${station.name} frees up in ~5 minutes. You're next!` });
        writeInboxItem({ userName: nextUser.name, type: "coming-soon", title: "Get Ready! ⚡", body: `${station.name} frees up in 5 mins. You're next!` });
        updateDoc(doc(db, "stations", station.id), { comingSoonNotified: true });
      }

      // B. Overdue — tiered escalation (DM → channel → channel+waitlist)
      if (elapsedSec >= totalSec) {
        const overdueMin = Math.floor((elapsedSec - totalSec) / 60);
        // Tier thresholds (minutes overdue)
        // 0  → personal DM/push reminder (every 5 min)
        // 10 → Teams channel ping with @user
        // 20 → Teams channel + waitlist members
        // 30 → Final urgent channel ping
        const currentLevel = station.escalationLevel || 0;
        let nextLevel = currentLevel;
        if (overdueMin >= 30) nextLevel = 3;
        else if (overdueMin >= 20) nextLevel = 2;
        else if (overdueMin >= 10) nextLevel = 1;

        // Personal reminder every 5 min (unchanged)
        if (now - lastOverdueAt > 300_000) {
          sendPushToUser({ db, userName: station.user, title: "Time's Up! 🔌",
            body: `Charging finished at ${station.name}. Please move your car.` });
          sendTeamsDM({ db, userName: station.user, title: "Time's Up! 🔌",
            message: `Charging finished at ${station.name}. Please move your car.` });
          writeInboxItem({ userName: station.user, type: "time-up", title: "Time's Up! 🔌",
            body: `Charging finished at ${station.name}. Please move your car.` });
          setLastOverdueAt(now);
        }

        // Channel escalation — only when crossing into a new tier (deduped via Firestore)
        if (nextLevel > currentLevel) {
          try {
            const ref = doc(db, "stations", station.id);
            const claimed = await runTransaction(db, async (tx) => {
              const snap = await tx.get(ref);
              if (!snap.exists()) return false;
              const stored = snap.data().escalationLevel || 0;
              if (nextLevel <= stored) return false;
              tx.update(ref, { escalationLevel: nextLevel });
              return true;
            });

            if (claimed) {
              const waiters = Array.isArray(station.waitingList) ? station.waitingList : [];
              const waiterNames = waiters.map(w => w.name).filter(Boolean);

              if (nextLevel === 1) {
                notifyTeams({ stationId: station.id, status: "Overdue",
                  user: station.user || userName, duration: expectedDuration,
                  message: `⏰ ${station.user} — your charging session at ${station.name} ended 10+ min ago. Please move your car.` });
              } else if (nextLevel === 2) {
                const ccList = waiterNames.length ? ` (Waiting: ${waiterNames.join(", ")})` : "";
                notifyTeams({ stationId: station.id, status: "Overdue",
                  user: station.user || userName, duration: expectedDuration,
                  message: `⚠️ ${station.user} — 20+ min overdue at ${station.name}. Please release the cable.${ccList}` });
                waiterNames.forEach((name) => {
                  sendTeamsDM({ db, userName: name, title: "Station blocked ⚠️",
                    message: `${station.name} is occupied past its slot by ${station.user}. We've escalated — hang tight.` });
                });
              } else if (nextLevel === 3) {
                notifyTeams({ stationId: station.id, status: "Overdue",
                  user: station.user || userName, duration: expectedDuration,
                  message: `🚨 URGENT: ${station.name} is 30+ min overdue. ${station.user}, please move your car immediately.` });
              }
            }
          } catch (e) {
            console.warn("Escalation transaction failed:", e);
          }
        }
      }
    }, 1000);

    return () => clearInterval(id);
  }, [status, timestamp, expectedDuration, lastOverdueAt, station, userName, waitingList]);

  // ── 3. Waitlist confirmation countdown ────────────────────────────────────
  useEffect(() => {
    const id = setInterval(() => {
      const first = waitingList[0];
      if (first?.notifiedAt && !first.confirmed) {
        const expiresIn = 300 - Math.floor((Date.now() - first.notifiedAt) / 1000);
        setCountdown(expiresIn > 0 ? expiresIn : 0);
      } else {
        setCountdown(null);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [waitingList]);

  // ── 3b. Auto-expire unconfirmed slot → promote next in queue ──────────────
  // Runs on every client; uses a Firestore transaction so only one write wins.
  useEffect(() => {
    const first = waitingList[0];
    if (!first?.notifiedAt || first.confirmed) return;

    const expiresAt    = first.notifiedAt + 300_000; // 5 min window
    const msUntilExpiry = expiresAt - Date.now();

    const fire = async () => {
      const ref = doc(db, "stations", station.id);
      try {
        const result = await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return null;
          const data    = snap.data();
          const list    = Array.isArray(data.waitingList) ? data.waitingList : [];
          const head    = list[0];

          // Re-check: someone else may have already expired/promoted/confirmed
          if (!head || head.confirmed) return null;
          if (head.notifiedAt !== first.notifiedAt) return null;
          if (Date.now() < head.notifiedAt + 300_000) return null;
          // Don't promote if station was re-occupied — they'd get a misleading "your turn"
          if (data.status !== "Free") {
            tx.update(ref, { waitingList: list.slice(1).map(e => ({ name: e.name, joinedAt: e.joinedAt })) });
            return { dropped: head, promoted: null };
          }

          const dropped = head;
          const rest    = list.slice(1);
          let updated;
          if (rest.length > 0) {
            const nextUp = { ...rest[0], notifiedAt: Date.now(), confirmed: false };
            updated = [nextUp, ...rest.slice(1).map(e => ({ name: e.name, joinedAt: e.joinedAt }))];
          } else {
            updated = [];
          }
          tx.update(ref, { waitingList: updated });
          return { dropped, promoted: updated[0] || null };
        });

        if (!result) return;

        // Notify the user who lost their slot
        const droppedName = result.dropped?.name;
        if (droppedName) {
          sendPushToUser({ db, userName: droppedName,
            title: "Slot Released ⌛",
            body: `You didn't confirm in time at ${station.name}. Re-join the waitlist if still needed.` });
          sendTeamsDM({ db, userName: droppedName,
            title: "Slot Released ⌛",
            message: `Your turn at ${station.name} expired (no confirmation in 5 min). Re-join the waitlist if still needed.` });
          writeInboxItem({ userName: droppedName, type: "booking-expired", title: "Slot Released ⌛",
            body: `Your turn at ${station.name} expired. Re-join the waitlist if still needed.` });
        }

        // Notify the newly promoted user
        if (result.promoted?.name) {
          notifyTeams({ stationId: station.id, status: "NextUp", user: result.promoted.name, duration: 0,
            message: `🔔 ${result.promoted.name}, it's your turn at ${station.name}! Confirm within 5 min.` });
          sendPushToUser({ db, userName: result.promoted.name,
            title: "It's Your Turn! 🔔",
            body: `${station.name} is free. Confirm within 5 minutes.` });
          sendTeamsDM({ db, userName: result.promoted.name,
            title: "It's Your Turn! 🔔",
            message: `You're up at ${station.name}. Open the app and confirm within 5 minutes.` });
          writeInboxItem({ userName: result.promoted.name, type: "your-turn", title: "It's Your Turn! 🔔",
            body: `${station.name} is free. Confirm within 5 minutes.` });
        }
      } catch (e) {
        console.warn("Auto-expire transaction failed:", e);
      }
    };

    if (msUntilExpiry <= 0) {
      fire();
      return;
    }
    const timer = setTimeout(fire, msUntilExpiry + 250); // small buffer
    return () => clearTimeout(timer);
  }, [waitingList, station.id, station.name]);

  // ── 4. How long user has been waiting ────────────────────────────────────
  useEffect(() => {
    const current = waitingList.find((e) => e.name === userName);
    if (!current?.joinedAt) return;
    const id = setInterval(() => setJoinedDuration(Math.floor((Date.now() - current.joinedAt) / 1000)), 1000);
    return () => clearInterval(id);
  }, [waitingList, userName]);

  // ── Helper: write a session record on stop ────────────────────────────────
  const writeSession = async () => {
    if (!timestamp || !userName) return;
    const durationMinutes = Math.round((Date.now() - timestamp) / 60_000);
    await addDoc(collection(db, "sessions"), {
      userName,
      stationId:       station.id,
      stationName:     station.name,
      startedAt:       timestamp,
      endedAt:         Date.now(),
      durationMinutes: durationMinutes > 0 ? durationMinutes : 1,
    });
  };

  // ── Actions ───────────────────────────────────────────────────────────────

  const handleStatusChange = async (newStatus, presetDurationMinutes) => {
    if (newStatus === "Free" && station.user && station.user !== userName) {
      alert("Only the person charging can mark this station as Free.");
      return;
    }

    // Gate: if someone has confirmed their turn, only they may start charging
    if (newStatus === "Occupied") {
      const reservedFor = waitingList.find((e) => e.confirmed);
      if (reservedFor && reservedFor.name !== userName) {
        alert(`Reserved for ${reservedFor.name}. Please join the waitlist.`);
        return;
      }
      const now = Date.now();
      const activeBooking = (bookings || []).find((b) => b.start <= now && b.end > now);
      if (activeBooking && activeBooking.user !== userName) {
        alert(`Scheduled for ${activeBooking.user} until ${new Date(activeBooking.end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`);
        return;
      }
    }

    let duration = 0;
    if (newStatus === "Occupied") {
      if (Number.isFinite(presetDurationMinutes) && presetDurationMinutes > 0) {
        duration = presetDurationMinutes;
      } else {
        const hours = prompt("Expected charging time in hours (e.g. 1.5):");
        if (!hours || isNaN(hours)) return;
        duration = parseFloat(hours) * 60;
      }
      // Remember user's last choice
      try { localStorage.setItem("lastChargeDuration", String(duration)); } catch {}
    }

    // Write session record when stopping
    if (newStatus === "Free" && status === "Occupied") await writeSession();

    const newTimestamp = newStatus === "Occupied" ? Date.now() : null;
    setStatus(newStatus);
    setTimestamp(newTimestamp);
    setExpectedDuration(duration);

    // Fetch car info + avatar when starting charging
    let userCar = "";
    let userCarBrand = "";
    let userAvatarEmoji = "";
    let userAvatarColor = "";
    if (newStatus === "Occupied" && userName) {
      try {
        const userDoc = await getDoc(doc(db, "users", userName));
        if (userDoc.exists()) {
          const data = userDoc.data();
          userCarBrand = data.carBrand || "";
          userCar = [data.carModel].filter(Boolean).join(" ");
          userAvatarEmoji = data.avatarEmoji || "";
          userAvatarColor = data.avatarColor || "";
        }
      } catch (e) { /* ignore */ }
    }

    const ref     = doc(db, "stations", station.id);
    const payload = {
      status:              newStatus,
      user:                newStatus === "Occupied" ? userName : "",
      userCar:             newStatus === "Occupied" ? userCar : "",
      userCarBrand:        newStatus === "Occupied" ? userCarBrand : "",
      userAvatarEmoji:     newStatus === "Occupied" ? userAvatarEmoji : "",
      userAvatarColor:     newStatus === "Occupied" ? userAvatarColor : "",
      timestamp:           newTimestamp,
      duration,
      comingSoonNotified:  false,
      escalationLevel:     0,
    };

    // If the confirmed first-in-queue is starting now, pop them off the waitlist
    if (newStatus === "Occupied" && waitingList[0]?.name === userName) {
      const trimmed = waitingList.slice(1).map(e => ({ name: e.name, joinedAt: e.joinedAt }));
      payload.waitingList = trimmed;
      setWaitingList(trimmed);
    }

    // Notify next person in queue when freeing
    if (newStatus === "Free" && waitingList.length > 0) {
      const nextUp  = { ...waitingList[0], notifiedAt: Date.now(), confirmed: false };
      const updated = [nextUp, ...waitingList.slice(1)].map((e, i) =>
        i === 0 ? e : { name: e.name, joinedAt: e.joinedAt }
      );
      payload.waitingList = updated;
      setWaitingList(updated);

      notifyTeams({ stationId: station.id, status: "NextUp", user: nextUp.name, duration: 0,
        message: `🔔 ${nextUp.name}, it's your turn at ${station.name}! You have 5 min to confirm.` });
      sendPushToUser({ db, userName: nextUp.name, title: "It's Your Turn! 🔔",
        body: `You can now charge at ${station.name}. Confirm within 5 minutes.` });
      sendTeamsDM({ db, userName: nextUp.name, title: "It's Your Turn! 🔔",
        message: `You can now charge at ${station.name}. Open the app and confirm within 5 minutes.` });
      writeInboxItem({ userName: nextUp.name, type: "your-turn", title: "It's Your Turn! 🔔",
        body: `You can now charge at ${station.name}. Confirm within 5 minutes.` });
    }

    await updateDoc(ref, payload);
    notifyTeams({ stationId: station.id, status: newStatus, user: userName || "Admin", duration });
    if (newStatus === "Occupied") haptic.success();
    else if (newStatus === "Free")  haptic.tap();
  };

  const handleBookingSubmit = async (date) => {
    const ref         = doc(db, "stations", station.id);
    const bookingInfo = { user: userName, time: date.toISOString() };
    await updateDoc(ref, { booking: bookingInfo, status: "Booking" });
    setBooking(bookingInfo);
    setStatus("Booking");
    notifyTeams({ stationId: station.id, status: "BookingConfirmed", user: userName,
      message: `📅 ${userName} booked ${station.name} for ${date.toLocaleString()}` });
  };

  // ── Scheduled bookings (multi-slot, conflict-checked) ────────────────────
  const handleScheduleBooking = async (startDate, durationMinutes) => {
    if (!userName?.trim()) { alert("Please enter your name first."); return { ok: false }; }
    const start = startDate instanceof Date ? startDate.getTime() : Number(startDate);
    const dur   = Number(durationMinutes);
    if (!Number.isFinite(start) || !Number.isFinite(dur) || dur <= 0) {
      alert("Invalid time or duration."); return { ok: false };
    }
    if (start < Date.now() - 60_000) { alert("Pick a future time."); return { ok: false }; }
    if (dur > 8 * 60) { alert("Max 8 hours per booking."); return { ok: false }; }
    const end = start + dur * 60_000;

    const ref = doc(db, "stations", station.id);
    try {
      const result = await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return { ok: false, reason: "Station not found" };
        const data = snap.data();
        const existing = Array.isArray(data.bookings) ? data.bookings : [];

        // Conflict check — any overlap with another booking
        const overlap = existing.find((b) => b.end > start && b.start < end);
        if (overlap) return { ok: false, reason: `Conflicts with ${overlap.user}'s booking` };

        const id = `${userName}-${start}`;
        const next = [...existing, { id, user: userName, start, end, createdAt: Date.now() }]
          .sort((a, b) => a.start - b.start);
        tx.update(ref, { bookings: next });
        return { ok: true };
      });

      if (result.ok) {
        notifyTeams({ stationId: station.id, status: "BookingScheduled", user: userName,
          message: `📅 ${userName} scheduled ${station.name} ${new Date(start).toLocaleString()} → ${new Date(end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` });
      } else {
        alert(result.reason || "Could not book.");
      }
      return result;
    } catch (e) {
      console.warn("Schedule booking failed:", e);
      alert("Could not book. Try again.");
      return { ok: false };
    }
  };

  const handleCancelScheduledBooking = async (bookingId) => {
    const ref = doc(db, "stations", station.id);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const data = snap.data();
        const existing = Array.isArray(data.bookings) ? data.bookings : [];
        const next = existing.filter((b) => b.id !== bookingId || b.user !== userName);
        tx.update(ref, { bookings: next });
      });
      notifyTeams({ stationId: station.id, status: "BookingCancelled", user: userName });
    } catch (e) { console.warn("Cancel scheduled failed:", e); }
  };

  const handleCancelBooking = async () => {
    if (!window.confirm("Cancel your booking?")) return; // legacy single-booking flow; UI confirm only
    await updateDoc(doc(db, "stations", station.id), { booking: null, status: "Free" });
    setBooking(null);
    setStatus("Free");
    notifyTeams({ stationId: station.id, status: "BookingCancelled", user: userName });
  };

  const handleJoinWaitingList = async () => {
    if (!userName?.trim()) return alert("Please enter your name first.");
    if (waitingList.some((e) => e.name === userName)) return alert("You're already in the queue.");
    let avatarEmoji = "";
    let avatarColor = "";
    try {
      const userDoc = await getDoc(doc(db, "users", userName));
      if (userDoc.exists()) {
        avatarEmoji = userDoc.data().avatarEmoji || "";
        avatarColor = userDoc.data().avatarColor || "";
      }
    } catch {}
    const entry   = { name: userName, joinedAt: Date.now(), avatarEmoji, avatarColor };
    const updated = [...waitingList, entry];
    await updateDoc(doc(db, "stations", station.id), { waitingList: updated });
    setWaitingList(updated);
    notifyTeams({ stationId: station.id, status: "Waiting", user: userName });
  };

  const handleLeaveWaitingList = async () => {
    const updated = waitingList.filter((e) => e.name !== userName);
    await updateDoc(doc(db, "stations", station.id), { waitingList: updated });
    setWaitingList(updated);
    notifyTeams({ stationId: station.id, status: "LeftWaiting", user: userName });
  };

  const handleExtendSession = async (addMinutes) => {
    haptic.tap();
    const extra = Number(addMinutes);
    if (!Number.isFinite(extra) || extra <= 0) return;
    if (status !== "Occupied" || station.user !== userName) {
      alert("Only the active user can extend the session.");
      return;
    }
    const currentDuration = Number(expectedDuration) || 0;
    const newDuration = currentDuration + extra;
    if (newDuration > 8 * 60) { alert("Max session length is 8 hours."); return; }

    await updateDoc(doc(db, "stations", station.id), {
      duration:          newDuration,
      escalationLevel:   0, // reset escalation since they're no longer overdue
    });
    setExpectedDuration(newDuration);
    notifyTeams({ stationId: station.id, status: "Occupied", user: userName, duration: newDuration,
      message: `⏱️ ${userName} extended ${station.name} by ${extra} min (new total ${newDuration} min).` });
  };

  const handleSetEta = async (etaMinutes) => {
    if (!userName?.trim()) return;
    const m = Number(etaMinutes);
    if (!Number.isFinite(m) || m < 0 || m > 60) return;
    const updated = waitingList.map((e) =>
      e.name === userName ? { ...e, etaAt: Date.now() + m * 60_000, etaMinutes: m } : e
    );
    await updateDoc(doc(db, "stations", station.id), { waitingList: updated });
    setWaitingList(updated);
    notifyTeams({ stationId: station.id, status: "Waiting", user: userName, duration: 0,
      message: `🚶 ${userName} is on the way to ${station.name} — ETA ${m} min.` });
  };

  const handleClearEta = async () => {
    const updated = waitingList.map((e) =>
      e.name === userName ? { name: e.name, joinedAt: e.joinedAt, ...(e.confirmed ? { confirmed: true } : {}), ...(e.notifiedAt ? { notifiedAt: e.notifiedAt } : {}) } : e
    );
    await updateDoc(doc(db, "stations", station.id), { waitingList: updated });
    setWaitingList(updated);
  };

  const handleSnoozeOverdue = async (minutes = 5) => {
    if (status !== "Occupied" || station.user !== userName) return;
    setLastOverdueAt(Date.now() + minutes * 60_000 - 300_000);
    notifyTeams({ stationId: station.id, status: "Occupied", user: userName,
      message: `🤫 ${userName} snoozed reminder at ${station.name} for ${minutes} min.` });
  };

  const handleConfirmTurn = async () => {
    haptic.success();
    const updated = waitingList.map((e, i) =>
      i === 0 && e.name === userName ? { ...e, confirmed: true } : e
    );
    await updateDoc(doc(db, "stations", station.id), { waitingList: updated });
    setWaitingList(updated);
    notifyTeams({ stationId: station.id, status: "ConfirmedTurn", user: userName, duration: 0,
      message: `✅ ${userName} confirmed their turn at ${station.name}.` });
  };

  const toggleAudio = (val) => {
    setAudioEnabled(val);
    localStorage.setItem("audio", String(val));
  };

  return {
    status, expectedDuration, timestamp, booking, waitingList, bookings,
    elapsed, countdown, joinedDuration, audioEnabled,
    handleStatusChange, handleBookingSubmit, handleCancelBooking,
    handleJoinWaitingList, handleLeaveWaitingList, handleConfirmTurn,
    handleScheduleBooking, handleCancelScheduledBooking,
    handleExtendSession,
    handleSetEta, handleClearEta,
    handleSnoozeOverdue,
    toggleAudio,
  };
};
