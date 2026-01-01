import React, { useMemo } from "react";
import {
  doc,
  updateDoc,
  arrayUnion,
  arrayRemove,
  runTransaction,
} from "firebase/firestore";
import { db } from "../firebase";
import { StationCard } from "./EVChargeUI";

// --- helpers ---
const normalizeStatus = (v) => {
  const s = String(v || "").toLowerCase();
  if (s.includes("occup")) return "occupied";
  if (s.includes("free")) return "free";
  if (s.includes("maint")) return "maintenance";
  if (s.includes("book")) return "booking";
  return "free";
};

const hhmm = (ms) => {
  if (!ms) return "";
  const d = new Date(ms);
  const h = String(d.getHours()).padStart(2, "0");
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${h}:${m}`;
};

const remainingSecondsFrom = (st) => {
  if (!st?.timestamp || !st?.duration) return 0;
  // Assuming duration is stored in **seconds** (adjust if your DB uses minutes)
  const endAt = Number(st.timestamp) + Number(st.duration) * 1000;
  const left = Math.ceil((endAt - Date.now()) / 1000);
  return left > 0 ? left : 0;
};

export default function StationCardSmart({ station, currentUserName }) {
  const ref = doc(db, "stations", station.id);
  const status = normalizeStatus(station.status);

  // Remaining countdown for occupied
  const remainingSeconds = useMemo(() => remainingSecondsFrom(station), [station?.timestamp, station?.duration]);

  // Booking/availability text
  const nextText = useMemo(() => {
    if (status === "booking" && station?.booking?.until) {
      return `Available until ${hhmm(station.booking.until)}`;
    }
    if (status === "free" && station?.booking?.until) {
      return `Available until ${hhmm(station.booking.until)}`;
    }
    return undefined;
  }, [status, station?.booking?.until]);

  // Waitlist confirm window for the current user
  const confirmSeconds = useMemo(() => {
    const hold = station?.waitingHold;
    if (!hold || hold.user !== currentUserName) return 0;
    const left = Math.ceil((Number(hold.until) - Date.now()) / 1000);
    return left > 0 ? left : 0;
  }, [station?.waitingHold, currentUserName]);

  const onViewImage = () => alert("Image modal not wired here — hook your existing viewer.");

  // --- Actions ---
  const markOccupied = async () => {
    if (!currentUserName) return alert("Please enter your name first.");
    // If there is an active hold for someone else — block
    const hold = station?.waitingHold;
    if (hold && hold.user && hold.user !== currentUserName && hold.until > Date.now()) {
      return alert("Another user has priority hold for this station.");
    }
    const input = prompt("Expected charging time (minutes):", "60");
    if (!input) return;
    const minutes = Math.max(1, Number(input));
    const durationSec = Math.round(minutes * 60);

    await updateDoc(ref, {
      status: "Occupied",
      user: currentUserName,
      timestamp: Date.now(),
      duration: durationSec,
      // clear booking & hold on occupy
      booking: null,
      waitingHold: null,
    });
  };

  const markFree = async () => {
    if (String(station?.user || "") !== String(currentUserName || "")) {
      return alert("Only the occupying user can mark this station as Free.");
    }
    // On free: start a 5 min hold for the first in waitlist (if any)
    const now = Date.now();
    let update = {
      status: "Free",
      user: "",
      timestamp: null,
      duration: null,
    };

    const first = Array.isArray(station?.waitingList) ? station.waitingList[0] : undefined;
    if (first) {
      update.waitingHold = { user: first, until: now + 5 * 60 * 1000 }; // 5 min window
    } else {
      update.waitingHold = null;
    }
    await updateDoc(ref, update);
  };

  const joinWaitlist = async () => {
    if (!currentUserName) return alert("Please enter your name first.");
    await updateDoc(ref, { waitingList: arrayUnion(currentUserName) });
    alert("Added to waitlist.");
  };

  const leaveWaitlist = async () => {
    if (!currentUserName) return;
    await updateDoc(ref, { waitingList: arrayRemove(currentUserName) });
    alert("Removed from waitlist.");
  };

  const openBooking = async () => {
    // Very simple prompt flow; replace with your calendar modal later
    const s = prompt("Enter end time (YYYY-MM-DD HH:mm in your local time):");
    if (!s) return;
    const parsed = Date.parse(s.replace(" ", "T"));
    if (isNaN(parsed) || parsed <= Date.now()) return alert("Invalid time.");
    await updateDoc(ref, {
      status: "booking",
      booking: {
        until: parsed,
        createdBy: currentUserName || "",
        createdAt: Date.now(),
      },
    });
  };

  const cancelBooking = async () => {
    await updateDoc(ref, { booking: null, status: "Free" });
  };

  const confirmTurn = async () => {
    if (!currentUserName) return;
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) throw new Error("Station missing.");
        const data = snap.data();
        const hold = data?.waitingHold;
        if (!hold || hold.user !== currentUserName || hold.until <= Date.now()) {
          throw new Error("No active hold for you.");
        }
        // Remove user from waitlist head if present
        let wl = Array.isArray(data.waitingList) ? [...data.waitingList] : [];
        wl = wl.filter((u) => u !== currentUserName);

        tx.update(ref, {
          status: "Occupied",
          user: currentUserName,
          timestamp: Date.now(),
          duration: 60 * 60, // default 60 min; user can extend later
          waitingList: wl,
          waitingHold: null,
          booking: null,
        });
      });
    } catch (e) {
      alert(e.message || "Failed to confirm turn.");
    }
  };

  // Primary label/action
  const primaryLabel =
    status === "free" ? "Mark Occupied"
    : status === "occupied" ? "Mark Free"
    : status === "booking" ? "Cancel Booking"
    : "Notify Admin";

  const onPrimary =
    status === "free" ? markOccupied
    : status === "occupied" ? markFree
    : status === "booking" ? cancelBooking
    : () => alert("Admin notified.");

  // Secondary actions
  const meOnWaitlist = Array.isArray(station?.waitingList) && station.waitingList.includes(currentUserName);

  const secondaryActions = [
    ...(meOnWaitlist ? [{ label: "Leave Waitlist", onClick: leaveWaitlist }] : [{ label: "Join Waitlist", onClick: joinWaitlist }]),
    ...(status !== "occupied" ? [{ label: "Available Dates", onClick: openBooking }] : []),
  ];

  return (
    <StationCard
      name={station.name || station.id}
      status={status}
      nextText={nextText}
      lastUpdatedText={"Live"}
      personName={status === "occupied" ? station.user : undefined}
      remainingSeconds={status === "occupied" ? remainingSeconds : 0}
      confirmSeconds={confirmSeconds || 0}
      onConfirmTurn={confirmSeconds > 0 ? confirmTurn : undefined}
      primaryLabel={primaryLabel}
      onPrimary={onPrimary}
      showImageButton
      onViewImage={onViewImage}
      secondaryActions={secondaryActions}
    />
  );
}
