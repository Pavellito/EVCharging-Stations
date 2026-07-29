import { useState, useEffect } from "react";
import { doc, updateDoc, addDoc, collection, getDoc, runTransaction } from "firebase/firestore";
import { toast } from "sonner";
import { db } from "../firebase";
import { notifyTeams } from "../utils/teams";
import { haptic } from "../utils/haptics";
import { deliver } from "../utils/notify";
import { useI18n } from "../i18n";

export const useStationLogic = (station, user) => {
  const userName = user?.name || "";
  const { t } = useI18n();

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
  // MOVED SERVER-SIDE: netlify/functions/check-sessions.js (every minute).
  //
  // This was a setInterval(1000) that ran once per station card in every open
  // browser. The escalation tiers were transaction-guarded, but the personal
  // overdue reminder was deduped by `lastOverdueAt` — React state, local to a
  // single tab — so N open tabs sent N pushes, N Teams DMs and N inbox rows
  // every five minutes. It also never fired when nobody had the app open,
  // which is precisely when "please move your car" matters.
  //
  // The server version dedups on Firestore fields (comingSoonNotified,
  // lastOverdueNotifiedAt, escalationLevel) inside transactions, so it fires
  // once per event regardless of how many clients are watching.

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

        // Lost their slot: inbox + push. No DM — nothing is time-boxed for
        // them any more and they are not blocking anyone.
        const droppedName = result.dropped?.name;
        if (droppedName) {
          deliver({
            userName: droppedName,
            type:  "booking-expired",
            title: "Slot Released ⌛",
            body:  `Your turn at ${station.name} expired. Re-join the waitlist if still needed.`,
            push:  true,
          });
        }

        // Promoted: inbox + push + DM. The 5-minute confirm window is the one
        // case where the redundancy earns its keep — missing it costs the slot.
        // No channel post: "it is X's turn" is noise for everyone but X.
        if (result.promoted?.name) {
          deliver({
            userName: result.promoted.name,
            type:  "your-turn",
            title: "It's Your Turn! 🔔",
            body:  `${station.name} is free. Confirm within 5 minutes.`,
            dmBody: `You're up at ${station.name}. Open the app and confirm within 5 minutes.`,
            push:  true,
            dm:    true,
          });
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
    const planned = Number(expectedDuration) || null;
    await addDoc(collection(db, "sessions"), {
      userName,
      stationId:       station.id,
      stationName:     station.name,
      startedAt:       timestamp,
      endedAt:         Date.now(),
      durationMinutes: durationMinutes > 0 ? durationMinutes : 1,
      // What they booked, and by how much they missed it — negative when they
      // came back early. Without these two, "released on time" is not something
      // the Stats screen can answer: a session record on its own says how long
      // someone charged, never how long they said they would.
      plannedMinutes:  planned,
      overrunMinutes:  planned ? durationMinutes - planned : null,
    });
  };

  // ── Actions ───────────────────────────────────────────────────────────────

  const handleStatusChange = async (newStatus, presetDurationMinutes) => {
    if (newStatus === "Free" && station.user && station.user !== userName) {
      toast.error(t("err.notYourSession"));
      return;
    }

    // Gate: if someone has confirmed their turn, only they may start charging
    if (newStatus === "Occupied") {
      const reservedFor = waitingList.find((e) => e.confirmed);
      if (reservedFor && reservedFor.name !== userName) {
        toast.error(t("err.reservedFor", { name: reservedFor.name }));
        return;
      }
      const now = Date.now();
      const activeBooking = (bookings || []).find((b) => b.start <= now && b.end > now);
      if (activeBooking && activeBooking.user !== userName) {
        toast.error(t("err.scheduledFor", {
          name: activeBooking.user,
          time: new Date(activeBooking.end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        }));
        return;
      }
    }

    let duration = 0;
    if (newStatus === "Occupied") {
      // Callers always pass a duration — StationCard's picker sheet supplies it.
      // Bail rather than guess if one ever doesn't; there used to be a prompt()
      // fallback here, but it was unreachable from the UI.
      if (!Number.isFinite(presetDurationMinutes) || presetDurationMinutes <= 0) {
        toast.error(t("err.invalidTime"));
        return;
      }
      duration = presetDurationMinutes;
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
    let userCarColor = "";
    let userAvatarEmoji = "";
    let userAvatarColor = "";
    if (newStatus === "Occupied" && userName) {
      try {
        const userDoc = await getDoc(doc(db, "users", userName));
        if (userDoc.exists()) {
          const data = userDoc.data();
          userCarBrand = data.carBrand || "";
          userCar = [data.carModel].filter(Boolean).join(" ");
          userCarColor = data.carColor || "";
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
      userCarColor:        newStatus === "Occupied" ? userCarColor : "",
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

      // Same policy as the auto-expire promotion above: inbox + push + DM for
      // the 5-minute confirm window, no channel post.
      deliver({
        userName: nextUp.name,
        type:  "your-turn",
        title: "It's Your Turn! 🔔",
        body:  `You can now charge at ${station.name}. Confirm within 5 minutes.`,
        dmBody: `You can now charge at ${station.name}. Open the app and confirm within 5 minutes.`,
        push:  true,
        dm:    true,
      });
    }

    await updateDoc(ref, payload);

    // The channel gets the event, not the row that changed. On release it also
    // gets how the session went against what was booked — that is the number
    // Stats scores people on, and a channel is where the habit forms.
    const whoDid = userName || "Admin";
    if (newStatus === "Occupied") {
      notifyTeams({
        event: "started", user: whoDid, stationId: station.id, stationName: station.name,
        duration, endsAt: newTimestamp + duration * 60_000,
        waiting: waitingList.map((e) => e.name).filter(Boolean),
      });
    } else if (newStatus === "Free") {
      notifyTeams({
        event: "released", user: station.user || whoDid,
        stationId: station.id, stationName: station.name,
        duration: expectedDuration,
        usedMinutes: timestamp ? Math.round((Date.now() - timestamp) / 60_000) : null,
        waiting: waitingList.map((e) => e.name).filter(Boolean),
      });
    }
    if (newStatus === "Occupied") haptic.success();
    else if (newStatus === "Free")  haptic.tap();
  };

  const handleBookingSubmit = async (date) => {
    const ref         = doc(db, "stations", station.id);
    const bookingInfo = { user: userName, time: date.toISOString() };
    await updateDoc(ref, { booking: bookingInfo, status: "Booking" });
    setBooking(bookingInfo);
    setStatus("Booking");
    notifyTeams({
      event: "booked", user: userName, stationId: station.id, stationName: station.name,
      slot: date.toLocaleString(),
    });
  };

  // ── Scheduled bookings (multi-slot, conflict-checked) ────────────────────
  const handleScheduleBooking = async (startDate, durationMinutes) => {
    if (!userName?.trim()) { toast.error(t("err.nameFirst")); return { ok: false }; }
    const start = startDate instanceof Date ? startDate.getTime() : Number(startDate);
    const dur   = Number(durationMinutes);
    if (!Number.isFinite(start) || !Number.isFinite(dur) || dur <= 0) {
      toast.error(t("err.invalidTime")); return { ok: false };
    }
    if (start < Date.now() - 60_000) { toast.error(t("err.futureTime")); return { ok: false }; }
    if (dur > 8 * 60) { toast.error(t("err.maxBooking")); return { ok: false }; }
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
        notifyTeams({
          event: "booked", user: userName, stationId: station.id, stationName: station.name,
          slot: `${new Date(start).toLocaleString()} to ${new Date(end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
          duration: durationMinutes,
        });
      } else {
        toast.error(result.reason || t("err.bookFailed"));
      }
      return result;
    } catch (e) {
      console.warn("Schedule booking failed:", e);
      toast.error(t("err.bookRetry"));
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
      notifyTeams({ event: "bookingCancelled", user: userName, stationId: station.id, stationName: station.name });
    } catch (e) { console.warn("Cancel scheduled failed:", e); }
  };

  // Legacy single-booking flow. Confirmation is a sonner action toast rather
  // than window.confirm — non-blocking, so this is fire-and-forget from the
  // button's onClick instead of awaiting a modal result.
  const handleCancelBooking = () => {
    const doCancel = async () => {
      await updateDoc(doc(db, "stations", station.id), { booking: null, status: "Free" });
      setBooking(null);
      setStatus("Free");
      notifyTeams({ event: "bookingCancelled", user: userName, stationId: station.id, stationName: station.name });
      toast.success(t("ok.bookingCancelled"));
    };

    toast(t("confirm.cancelBooking"), {
      action: { label: t("confirm.yes"), onClick: () => { doCancel(); } },
      cancel: { label: t("confirm.no"), onClick: () => {} },
    });
  };

  const handleJoinWaitingList = async () => {
    if (!userName?.trim()) return toast.error(t("err.nameFirst"));
    if (waitingList.some((e) => e.name === userName)) return toast.error(t("err.alreadyQueued"));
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
    // No Teams channel post. Joining a queue is visible in the app to anyone
    // who cares and does not warrant interrupting the whole channel.
  };

  const handleLeaveWaitingList = async () => {
    const updated = waitingList.filter((e) => e.name !== userName);
    await updateDoc(doc(db, "stations", station.id), { waitingList: updated });
    setWaitingList(updated);
    // No Teams channel post — see handleJoinWaitingList.
  };

  const handleExtendSession = async (addMinutes) => {
    haptic.tap();
    const extra = Number(addMinutes);
    if (!Number.isFinite(extra) || extra <= 0) return;
    if (status !== "Occupied" || station.user !== userName) {
      toast.error(t("err.notActiveUser"));
      return;
    }
    const currentDuration = Number(expectedDuration) || 0;
    const newDuration = currentDuration + extra;
    if (newDuration > 8 * 60) { toast.error(t("err.maxSession")); return; }

    await updateDoc(doc(db, "stations", station.id), {
      duration:          newDuration,
      escalationLevel:   0, // reset escalation since they're no longer overdue
    });
    setExpectedDuration(newDuration);
    notifyTeams({
      event: "extended", user: userName, stationId: station.id, stationName: station.name,
      addedMinutes: extra, duration: newDuration,
      endsAt: (timestamp || Date.now()) + newDuration * 60_000,
      waiting: waitingList.map((e) => e.name).filter(Boolean),
    });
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
    notifyTeams({
      event: "onTheWay", user: userName, stationId: station.id, stationName: station.name,
      etaMinutes: m,
    });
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

    // Snooze has to be persisted now that the reminder fires server-side.
    // check-sessions sends when (now - lastOverdueNotifiedAt) >= 5 min, so
    // pushing the field forward to (now + minutes - 5min) makes the next
    // reminder land exactly `minutes` from now. Setting local state here
    // would do nothing at all — the server never sees it.
    const REMINDER_INTERVAL_MS = 5 * 60_000;
    await updateDoc(doc(db, "stations", station.id), {
      lastOverdueNotifiedAt: Date.now() + minutes * 60_000 - REMINDER_INTERVAL_MS,
    });

    notifyTeams({
      event: "snoozed", user: userName, stationId: station.id, stationName: station.name,
      snoozeMinutes: minutes,
      endedAt: timestamp && expectedDuration ? timestamp + expectedDuration * 60_000 : null,
      waiting: waitingList.map((e) => e.name).filter(Boolean),
    });
  };

  const handleConfirmTurn = async () => {
    haptic.success();
    const updated = waitingList.map((e, i) =>
      i === 0 && e.name === userName ? { ...e, confirmed: true } : e
    );
    await updateDoc(doc(db, "stations", station.id), { waitingList: updated });
    setWaitingList(updated);
    notifyTeams({
      event: "confirmedTurn", user: userName, stationId: station.id, stationName: station.name,
      waiting: updated.slice(1).map((e) => e.name).filter(Boolean),
    });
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

