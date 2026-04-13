import { useState, useEffect } from "react";
import { doc, updateDoc, addDoc, collection, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { notifyTeams, sendTeamsDM } from "../utils/teams";
import { sendPushToUser } from "../utils/push";

export const useStationLogic = (station, user) => {
  const userName = user?.name || "";

  // Firestore-backed station state (stays in sync via parent onSnapshot)
  const [status,           setStatus]           = useState(station.status);
  const [expectedDuration, setExpectedDuration] = useState(station.duration || 0);
  const [timestamp,        setTimestamp]         = useState(station.timestamp || null);
  const [booking,          setBooking]           = useState(station.booking || null);
  const [waitingList,      setWaitingList]       = useState(station.waitingList || []);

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
        updateDoc(doc(db, "stations", station.id), { comingSoonNotified: true });
      }

      // B. Overdue — remind current user every 5 minutes
      if (elapsedSec >= totalSec && now - lastOverdueAt > 300_000) {
        const msg = `⏰ Time's up at ${station.name}. ${station.user}, please release the cable.`;
        notifyTeams({ stationId: station.id, status: "Overdue", user: station.user || userName, duration: expectedDuration, message: msg });
        sendPushToUser({ db, userName: station.user, title: "Time's Up! 🔌", body: `Charging finished at ${station.name}. Please move your car.` });
        sendTeamsDM({ db, userName: station.user, title: "Time's Up! 🔌", message: `Charging finished at ${station.name}. Please move your car.` });
        setLastOverdueAt(now);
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

  const handleStatusChange = async (newStatus) => {
    if (newStatus === "Free" && station.user && station.user !== userName) {
      alert("Only the person charging can mark this station as Free.");
      return;
    }

    let duration = 0;
    if (newStatus === "Occupied") {
      const hours = prompt("Expected charging time in hours (e.g. 1.5):");
      if (!hours || isNaN(hours)) return;
      duration = parseFloat(hours) * 60;
    }

    // Write session record when stopping
    if (newStatus === "Free" && status === "Occupied") await writeSession();

    const newTimestamp = newStatus === "Occupied" ? Date.now() : null;
    setStatus(newStatus);
    setTimestamp(newTimestamp);
    setExpectedDuration(duration);

    // Fetch car info when starting charging
    let userCar = "";
    let userCarBrand = "";
    if (newStatus === "Occupied" && userName) {
      try {
        const userDoc = await getDoc(doc(db, "users", userName));
        if (userDoc.exists()) {
          const data = userDoc.data();
          userCarBrand = data.carBrand || "";
          userCar = [data.carModel].filter(Boolean).join(" ");
        }
      } catch (e) { /* ignore */ }
    }

    const ref     = doc(db, "stations", station.id);
    const payload = {
      status:              newStatus,
      user:                newStatus === "Occupied" ? userName : "",
      userCar:             newStatus === "Occupied" ? userCar : "",
      userCarBrand:        newStatus === "Occupied" ? userCarBrand : "",
      timestamp:           newTimestamp,
      duration,
      comingSoonNotified:  false,
    };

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
    }

    await updateDoc(ref, payload);
    notifyTeams({ stationId: station.id, status: newStatus, user: userName || "Admin", duration });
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

  const handleCancelBooking = async () => {
    if (!window.confirm("Cancel your booking?")) return;
    await updateDoc(doc(db, "stations", station.id), { booking: null, status: "Free" });
    setBooking(null);
    setStatus("Free");
    notifyTeams({ stationId: station.id, status: "BookingCancelled", user: userName });
  };

  const handleJoinWaitingList = async () => {
    if (!userName?.trim()) return alert("Please enter your name first.");
    if (waitingList.some((e) => e.name === userName)) return alert("You're already in the queue.");
    const entry   = { name: userName, joinedAt: Date.now() };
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

  const handleConfirmTurn = async () => {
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
    status, expectedDuration, timestamp, booking, waitingList,
    elapsed, countdown, joinedDuration, audioEnabled,
    handleStatusChange, handleBookingSubmit, handleCancelBooking,
    handleJoinWaitingList, handleLeaveWaitingList, handleConfirmTurn,
    toggleAudio,
  };
};
