import { useState, useEffect } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { notifyTeams } from "../utils/teams";
import { sendPush } from "../utils/push";

export const useStationLogic = (station, user) => {
    const userName = user?.name || "";

    // Firestore-backed station state
    const [status, setStatus] = useState(station.status);
    const [expectedDuration, setExpectedDuration] = useState(station.duration || 0); // minutes
    const [timestamp, setTimestamp] = useState(station.timestamp || null); // ms
    const [booking, setBooking] = useState(station.booking || null);
    const [waitingList, setWaitingList] = useState(station.waitingList || []);

    // Timer states
    const [elapsed, setElapsed] = useState(0);
    const [countdown, setCountdown] = useState(null);
    const [joinedDuration, setJoinedDuration] = useState(0);

    // Notification states
    const [lastOverdueNotifiedAt, setLastOverdueNotifiedAt] = useState(0);
    const [lastWaitingReminderAt, setLastWaitingReminderAt] = useState(0);
    // New notification states
    const [lastComingSoonNotifiedAt, setLastComingSoonNotifiedAt] = useState(0);
    const [lastReleaseNotifiedAt, setLastReleaseNotifiedAt] = useState(0);
    const [audioEnabled, setAudioEnabled] = useState(() => localStorage.getItem("audio") !== "false");

    // ---- 1. Elapsed Timer ----
    useEffect(() => {
        if (status !== "Occupied" || !timestamp) {
            setElapsed(0);
            return;
        }
        const id = setInterval(() => {
            setElapsed(Math.floor((Date.now() - timestamp) / 1000));
        }, 1000);
        return () => clearInterval(id);
    }, [status, timestamp]);

    // ---- 2. Teams Overdue Ping & Release Cable Reminder ----
    useEffect(() => {
        if (status !== "Occupied" || !timestamp || !expectedDuration) return;
        const id = setInterval(() => {
            const now = Date.now();
            const elapsedSeconds = (now - timestamp) / 1000;
            const totalSeconds = expectedDuration * 60;
            const remainingSeconds = totalSeconds - elapsedSeconds;

            // A. Coming Soon (5 min warning) for next user
            if (remainingSeconds <= 300 && remainingSeconds > 0 && waitingList.length > 0) {
                if (now - lastComingSoonNotifiedAt > 300000) { // Notify once per session roughly
                    const nextUser = waitingList[0];
                    sendPush({
                        topic: `user-${nextUser.name}`,
                        title: "Get Ready! ⚡",
                        body: `The station at ${station.name} will be free in ~5 minutes.`
                    });
                    setLastComingSoonNotifiedAt(now);
                }
            }

            // B. Release Cable (Time's Up) for current user
            if (elapsedSeconds >= totalSeconds) {
                if (now - lastReleaseNotifiedAt > 300000) { // Remind every 5 mins if ignored
                    sendPush({
                        topic: `user-${station.user}`,
                        title: "Time's Up! 🔌",
                        body: `Charging finished at ${station.name}. Please release the cable.`
                    });
                    setLastReleaseNotifiedAt(now);
                }
            }

            // C. Teams Overdue (Legacy logic, kept for admin)
            const isOverdue = elapsedSeconds > totalSeconds;
            if (isOverdue && now - lastOverdueNotifiedAt >= 300000) {
                notifyTeams({
                    stationId: station.id,
                    status: "Overdue",
                    user: station.user || userName,
                    duration: expectedDuration,
                    message: `⏰ ${station.user} is overdue at ${station.name}.`,
                });
                // Also send push to user again via this legacy block if preferred, but handled in B above.
                setLastOverdueNotifiedAt(now);
            }
        }, 1000);
        return () => clearInterval(id);
    }, [status, timestamp, expectedDuration, lastOverdueNotifiedAt, lastComingSoonNotifiedAt, lastReleaseNotifiedAt, station.id, station.name, station.user, userName, waitingList]);

    // ---- 3. Waiting List Countdown ----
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

    // ---- 4. Join Duration ----
    useEffect(() => {
        const current = waitingList.find(e => e.name === userName);
        if (!current?.joinedAt) return;
        const id = setInterval(() => {
            setJoinedDuration(Math.floor((Date.now() - current.joinedAt) / 1000));
        }, 1000);
        return () => clearInterval(id);
    }, [waitingList, userName]);

    // ---- 5. Waiting User Reminder ----
    useEffect(() => {
        const id = setInterval(() => {
            const first = waitingList[0];
            if (
                first?.name === userName &&
                !first.confirmed &&
                Date.now() - lastWaitingReminderAt > 300000
            ) {
                notifyTeams({
                    stationId: station.id,
                    status: "WaitingReminder",
                    user: userName,
                    duration: 0,
                    message: `🔔 ${userName}, you are still first in line at ${station.name}. Please confirm if you're ready.`,
                });
                sendPush({
                    topic: `user-${userName}`,
                    title: "Still Waiting?",
                    body: `You are first in line at ${station.name}. Please confirm!`
                });
                setLastWaitingReminderAt(Date.now());
            }
        }, 30000);
        return () => clearInterval(id);
    }, [waitingList, userName, lastWaitingReminderAt, station.id, station.name]);

    // ---- Actions ----

    const handleStatusChange = async (newStatus) => {
        if (newStatus === "Free" && station.user && station.user !== userName) {
            alert("Only the user who occupied this station can mark it as Free.");
            return;
        }

        let duration = 0;
        if (newStatus === "Occupied") {
            const hours = prompt("Expected remaining time in HOURS:");
            if (!hours || isNaN(hours)) return;
            duration = parseFloat(hours) * 60; // minutes
        }

        const newTimestamp = newStatus === "Occupied" ? Date.now() : null;
        setStatus(newStatus);
        setTimestamp(newTimestamp);
        setExpectedDuration(duration);

        const ref = doc(db, "stations", station.id);
        const payload = {
            status: newStatus,
            user: newStatus === "Occupied" ? userName : "",
            timestamp: newTimestamp,
            duration,
        };

        if (newStatus === "Free" && waitingList.length > 0) {
            const nextUp = { ...waitingList[0], notifiedAt: Date.now(), confirmed: false };
            const updated = [nextUp, ...waitingList.slice(1)].map((e, i) =>
                i === 0 ? e : { name: e.name, joinedAt: e.joinedAt }
            );
            payload.waitingList = updated;
            setWaitingList(updated);

            await notifyTeams({
                stationId: station.id,
                status: "NextUp",
                user: nextUp.name,
                duration: 0,
                message: `Hi ${nextUp.name}, it's your turn at ${station.name}. You have 5 minutes to confirm.`,
            });
            sendPush({
                topic: `user-${nextUp.name}`,
                title: "It's Your Turn!",
                body: `You can now charge at ${station.name}. You have 5 minutes to confirm.`
            });
        }

        await updateDoc(ref, payload);
        await notifyTeams({
            stationId: station.id,
            status: newStatus,
            user: userName || "EV Charging Admin",
            duration,
        });
    };

    const handleBookingSubmit = async (date) => {
        const ref = doc(db, "stations", station.id);
        const bookingInfo = { user: userName, time: date.toISOString() };
        await updateDoc(ref, { booking: bookingInfo });
        setBooking(bookingInfo);
        alert(`Booking confirmed for ${date.toString()}`);
    };

    const handleCancelBooking = async () => {
        if (!window.confirm("Cancel your booking?")) return;
        const ref = doc(db, "stations", station.id);
        await updateDoc(ref, { booking: null });
        setBooking(null);
        await notifyTeams({ stationId: station.id, status: "BookingCancelled", user: userName });
    };

    const handleJoinWaitingList = async () => {
        if (!userName?.trim()) return alert("Please log in with your name.");
        if (waitingList.some(e => e.name === userName)) return alert("Already in waiting list.");

        const entry = { name: userName, joinedAt: Date.now() };
        const updated = [...waitingList, entry];
        const ref = doc(db, "stations", station.id);
        await updateDoc(ref, { waitingList: updated });
        setWaitingList(updated);
        await notifyTeams({ stationId: station.id, status: "Waiting", user: userName });
    };

    const handleLeaveWaitingList = async () => {
        const updated = waitingList.filter(e => e.name !== userName);
        const ref = doc(db, "stations", station.id);
        await updateDoc(ref, { waitingList: updated });
        setWaitingList(updated);
        await notifyTeams({ stationId: station.id, status: "LeftWaiting", user: userName });
    };

    const handleConfirmTurn = async () => {
        const updated = waitingList.map((e, i) => (i === 0 && e.name === userName ? { ...e, confirmed: true } : e));
        const ref = doc(db, "stations", station.id);
        await updateDoc(ref, { waitingList: updated });
        setWaitingList(updated);
        await notifyTeams({
            stationId: station.id,
            status: "ConfirmedTurn",
            user: userName,
            duration: 0,
            message: `${userName} has confirmed their turn at ${station.name}.`,
        });
    };

    const toggleAudio = (val) => {
        setAudioEnabled(val);
        localStorage.setItem("audio", String(val));
    };

    return {
        // State
        status,
        expectedDuration,
        timestamp,
        booking,
        waitingList,
        elapsed,
        countdown,
        joinedDuration,
        audioEnabled,

        // Actions
        handleStatusChange,
        handleBookingSubmit,
        handleCancelBooking,
        handleJoinWaitingList,
        handleLeaveWaitingList,
        handleConfirmTurn,
        toggleAudio
    };
};
