import React, { useEffect, useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { getMessaging, onMessage } from "firebase/messaging";

import { initializeApp } from "firebase/app";
import { firebaseConfig } from "../firebase";

import { doc, updateDoc, collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";

const notifyTeams = async ({ stationId, status, user, duration }) => {
  try {
    const response = await fetch("https://firestore-teams-notifier.onrender.com/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stationId, status, user, duration }),
    });

    if (!response.ok) {
      console.error("❌ Teams notification failed:", await response.text());
    } else {
      console.log("✅ Teams notification sent.");
    }
  } catch (error) {
    console.error("❌ Error sending Teams notification:", error);
  }
};

const StationCard = ({ station, user }) => {
  const [status, setStatus] = useState(station.status);
  const userName = user.name;
  const [elapsed, setElapsed] = useState(0);
  const [showBooking, setShowBooking] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [expectedDuration, setExpectedDuration] = useState(station.duration || 0);
  const [timestamp, setTimestamp] = useState(station.timestamp || null);
  const [booking, setBooking] = useState(station.booking || null);
  const [waitingList, setWaitingList] = useState(station.waitingList || []);
  const [allBookings, setAllBookings] = useState([]);
  const [countdown, setCountdown] = useState(null);

  const app = initializeApp(firebaseConfig);
  const functions = getFunctions(app);
  const sendOverdueAlert = httpsCallable(functions, "sendOverdueAlert");
  const messaging = getMessaging();
  onMessage(messaging, (payload) => {
    console.log("🔔 Foreground FCM message received:", payload);
    if (audioEnabled && document.visibilityState === "visible") {
      const sound = new Audio("/sounds/release-reminder-friendly.mp3");
      sound.play().catch(e => console.warn("Foreground sound blocked:", e));
    }
  });



const [joinedDuration, setJoinedDuration] = useState(0);

// ⏳ Track waiting duration
useEffect(() => {
  let timer;
  const current = waitingList.find(entry => entry.name === userName);
  if (current?.joinedAt) {
    timer = setInterval(() => {
      const seconds = Math.floor((Date.now() - current.joinedAt) / 1000);
      setJoinedDuration(seconds);
    }, 1000);
  }
  
{joinedDuration > 0 && waitingList.some(entry => entry.name === userName) && (
  <div className="mt-2 p-2 bg-blue-100 text-center text-blue-900 font-bold rounded">
    ⌛ You joined the waiting list {Math.floor(joinedDuration / 60)}m {joinedDuration % 60}s ago.
  </div>
)}

{status === "Occupied" && expectedDuration > 0 && elapsed > expectedDuration * 60 && station.user === userName && (
  <div className="mt-2 p-2 bg-red-100 dark:bg-red-700 text-center text-black dark:text-white font-bold rounded">
    ⏰ Your estimated time is over. Please release the station.
  </div>
)}

{waitingList.length > 0 && waitingList[0]?.name === userName && !waitingList[0]?.confirmed && (
  <div className="mt-2 p-2 bg-yellow-100 text-center text-yellow-800 font-bold rounded">
    🚗 You're first in line. Station will be free soon. Get ready to confirm!
  </div>
)}


  return () => clearInterval(timer);
}, [waitingList, userName]);

  const [overdueNotified, setOverdueNotified] = useState(false);
  const [lastOverdueNotifiedAt, setLastOverdueNotifiedAt] = useState(0);
  // ⏹️ Removed lastWaitingReminderAt state
const [audioEnabled, setAudioEnabled] = useState(() => {
    return localStorage.getItem("audio") !== "false";
  });
  const [showPlayer, setShowPlayer] = useState(() => {
    const saved = localStorage.getItem("showPlayer");
    return saved !== "false";
  });

  useEffect(() => {
  if (status !== "Occupied" || station.user !== userName || !expectedDuration || !timestamp) return;

  const interval = setInterval(() => {
    const currentTime = Date.now();
    const elapsedSeconds = Math.floor((currentTime - timestamp) / 1000);
    setElapsed(elapsedSeconds);
    const isOverdue = elapsedSeconds > expectedDuration * 60;

    if (isOverdue && currentTime - lastOverdueNotifiedAt >= 300000) {
      notifyTeams({
        stationId: station.id,
        status: "Overdue",
        user: userName,
        duration: expectedDuration,
        message: `⏰ ${userName} is overdue at ${station.name}. Expected time exceeded.`,
      });
      setLastOverdueNotifiedAt(currentTime);
      console.log("Overdue notification sent at", new Date(currentTime).toLocaleTimeString());
    }
  }, 1000);

  return () => clearInterval(interval);
}, [status, station.user, userName, expectedDuration, timestamp, lastOverdueNotifiedAt]);

  useEffect(() => {
    const fetchBookings = async () => {
      const querySnapshot = await getDocs(collection(db, "stations"));
      const bookings = [];
      querySnapshot.forEach(doc => {
        const data = doc.data();
        if (data.booking) {
          bookings.push({ stationName: data.name, ...data.booking });
        }
      });
      setAllBookings(bookings);
    };

    fetchBookings();
  }, [showBooking]);


  useEffect(() => {
    const interval = setInterval(() => {
      const first = waitingList[0];
      if (first?.notifiedAt && !first.confirmed) {
        const expiresIn = 300 - Math.floor((Date.now() - first.notifiedAt) / 1000);
        setCountdown(expiresIn > 0 ? expiresIn : 0);
      } else {
        setCountdown(null);
      }
    }, 1000);
    
{joinedDuration > 0 && waitingList.some(entry => entry.name === userName) && (
  <div className="mt-2 p-2 bg-blue-100 text-center text-blue-900 font-bold rounded">
    ⌛ You joined the waiting list {Math.floor(joinedDuration / 60)}m {joinedDuration % 60}s ago.
  </div>
)}

{status === "Occupied" && expectedDuration > 0 && elapsed > expectedDuration * 60 && station.user === userName && (
  <div className="mt-2 p-2 bg-red-100 dark:bg-red-700 text-center text-black dark:text-white font-bold rounded">
    ⏰ Your estimated time is over. Please release the station.
  </div>
)}

{waitingList.length > 0 && waitingList[0]?.name === userName && !waitingList[0]?.confirmed && (
  <div className="mt-2 p-2 bg-yellow-100 text-center text-yellow-800 font-bold rounded">
    🚗 You're first in line. Station will be free soon. Get ready to confirm!
  </div>
)}


  return () => clearInterval(interval);
  }, [waitingList]);

  useEffect(() => {
    let interval;
    const first = waitingList[0];
    if (first?.notifiedAt && !first.confirmed && first.name === userName) {
      interval = setInterval(() => {
        if (audioEnabled) {
          const sound = (() => { const el = document.getElementById(`confirm-audio-${station.id}`); if (el) { el.pause(); el.currentTime = 0; el.play().catch(err => console.warn('Audio blocked:', err)); } })();
          sound.play().catch(e => console.warn('Audio blocked by browser:', e));
        }
      }, 30000); // every 30 seconds
    }
    
{joinedDuration > 0 && waitingList.some(entry => entry.name === userName) && (
  <div className="mt-2 p-2 bg-blue-100 text-center text-blue-900 font-bold rounded">
    ⌛ You joined the waiting list {Math.floor(joinedDuration / 60)}m {joinedDuration % 60}s ago.
  </div>
)}

{status === "Occupied" && expectedDuration > 0 && elapsed > expectedDuration * 60 && station.user === userName && (
  <div className="mt-2 p-2 bg-red-100 dark:bg-red-700 text-center text-black dark:text-white font-bold rounded">
    ⏰ Your estimated time is over. Please release the station.
  </div>
)}

{waitingList.length > 0 && waitingList[0]?.name === userName && !waitingList[0]?.confirmed && (
  <div className="mt-2 p-2 bg-yellow-100 text-center text-yellow-800 font-bold rounded">
    🚗 You're first in line. Station will be free soon. Get ready to confirm!
  </div>
)}


  return () => clearInterval(interval);
  }, [waitingList, userName]);

// 🔊 Reminder for users in waiting list who are first
useEffect(() => {
  let interval;
  const first = waitingList[0];
  if (first?.notifiedAt && !first.confirmed && first.name === userName && audioEnabled) {
    interval = setInterval(() => {
      const sound = (() => { const el = document.getElementById(`confirm-audio-${station.id}`); if (el) { el.pause(); el.currentTime = 0; el.play().catch(err => console.warn('Audio blocked:', err)); } })();
      sound.play().catch(e => console.warn('Audio blocked:', e));
    }, 300000); // every 5 minutes
  }
  
{joinedDuration > 0 && waitingList.some(entry => entry.name === userName) && (
  <div className="mt-2 p-2 bg-blue-100 text-center text-blue-900 font-bold rounded">
    ⌛ You joined the waiting list {Math.floor(joinedDuration / 60)}m {joinedDuration % 60}s ago.
  </div>
)}

{status === "Occupied" && expectedDuration > 0 && elapsed > expectedDuration * 60 && station.user === userName && (
  <div className="mt-2 p-2 bg-red-100 dark:bg-red-700 text-center text-black dark:text-white font-bold rounded">
    ⏰ Your estimated time is over. Please release the station.
  </div>
)}

{waitingList.length > 0 && waitingList[0]?.name === userName && !waitingList[0]?.confirmed && (
  <div className="mt-2 p-2 bg-yellow-100 text-center text-yellow-800 font-bold rounded">
    🚗 You're first in line. Station will be free soon. Get ready to confirm!
  </div>
)}


  return () => clearInterval(interval);
}, [waitingList, userName, audioEnabled]);

// 🔊 Reminder for overdue occupied user
useEffect(() => {
  let interval;
  const overdue = status === "Occupied" && userName === station.user &&
    expectedDuration > 0 && timestamp &&
    ((Date.now() - timestamp) / 1000 > expectedDuration * 60);

  if (overdue && audioEnabled) {
    interval = setInterval(() => {
      const sound = (() => { const el = document.getElementById(`overdue-audio-${station.id}`); if (el) { el.pause(); el.currentTime = 0; el.play().catch(err => console.warn('Audio blocked:', err)); } })();
      sound.play().catch(e => console.warn('Audio blocked:', e));
    }, 300000); // every 5 minutes
  }

  
{joinedDuration > 0 && waitingList.some(entry => entry.name === userName) && (
  <div className="mt-2 p-2 bg-blue-100 text-center text-blue-900 font-bold rounded">
    ⌛ You joined the waiting list {Math.floor(joinedDuration / 60)}m {joinedDuration % 60}s ago.
  </div>
)}

{status === "Occupied" && expectedDuration > 0 && elapsed > expectedDuration * 60 && station.user === userName && (
  <div className="mt-2 p-2 bg-red-100 dark:bg-red-700 text-center text-black dark:text-white font-bold rounded">
    ⏰ Your estimated time is over. Please release the station.
  </div>
)}

{waitingList.length > 0 && waitingList[0]?.name === userName && !waitingList[0]?.confirmed && (
  <div className="mt-2 p-2 bg-yellow-100 text-center text-yellow-800 font-bold rounded">
    🚗 You're first in line. Station will be free soon. Get ready to confirm!
  </div>
)}


  return () => clearInterval(interval);
}, [status, expectedDuration, timestamp, userName, station.user, audioEnabled]);




  const handleStatusChange = async (newStatus) => {
    if (newStatus === "Free" && station.user && station.user !== userName) {
      alert("Only the user who occupied this station can mark it as Free.");
      return;
    }

    let duration = 0;
    if (newStatus === "Occupied") {
      const hours = prompt("Expected remaining time in HOURS:");
      if (!hours || isNaN(hours)) return;
      duration = parseFloat(hours) * 60;
    }

    const newTimestamp = newStatus === "Occupied" ? Date.now() : null;

    setStatus(newStatus);
    setTimestamp(newTimestamp);
    setExpectedDuration(duration);

    const docRef = doc(db, "stations", station.id);
    const updatePayload = {
      status: newStatus,
      user: newStatus === "Occupied" ? userName : "",
      timestamp: newTimestamp,
      duration,
    };

    // ✅ Notify next-in-line if station becomes free and waiting list exists
    if (newStatus === "Free" && waitingList.length > 0) {
      const nextUp = {
        ...waitingList[0],
        notifiedAt: Date.now(),
        confirmed: false,
      };

      const updatedList = [nextUp, ...waitingList.slice(1)].map((entry, index) => {
        if (index !== 0) {
          const { notifiedAt, confirmed, ...rest } = entry;
          return rest;
        }
        return entry;
      });


useEffect(() => {
  const isOverdue =
    status === "Occupied" &&
    station.user === userName &&
    expectedDuration > 0 &&
    elapsed > expectedDuration * 60;

  if (isOverdue && !overdueNotified) {
    notifyTeams({
      stationId: station.id,
      status: "Overdue",
      user: userName,
      duration: expectedDuration,
      message: `${userName} is overdue at ${station.name}. Expected time exceeded.`,
    });
    setOverdueNotified(true);
        setLastOverdueNotifiedAt(Date.now());
  }

  if (!isOverdue && overdueNotified) {
    setOverdueNotified(false);
  }
}, [elapsed, status, station.user, userName, expectedDuration, overdueNotified]);




      updatePayload.waitingList = updatedList;
      setWaitingList(updatedList);

      // 📨 Send structured notification message for NextUp
      await notifyTeams({
        stationId: station.id,
        status: "NextUp",
        user: nextUp.name,
        duration: 0,
        message: `Hi ${nextUp.name}, it's your turn at ${station.name}. You have 5 minutes to confirm.`
      });
    }

    await updateDoc(docRef, updatePayload);

    await notifyTeams({
      stationId: station.id,
      status: newStatus,
      user: userName || "EV Charging Admin",
      duration,
    });
  };

  const handleBookingSubmit = async () => {
    const docRef = doc(db, "stations", station.id);
    const bookingInfo = {
      user: userName,
      time: selectedDate.toISOString(),
    };

    await updateDoc(docRef, { booking: bookingInfo });
    setBooking(bookingInfo);
    setShowBooking(false);
    alert(`Booking confirmed for ${selectedDate.toString()}`);
  };

  const handleCancelBooking = async () => {
    const confirmCancel = window.confirm("Are you sure you want to cancel your booking?");
    if (!confirmCancel) return;

    const docRef = doc(db, "stations", station.id);
    await updateDoc(docRef, { booking: null });
    setBooking(null);

    await notifyTeams({
      stationId: station.id,
      status: "BookingCancelled",
      user: userName,
    });
  };

  const handleJoinWaitingList = async () => {
    if (!userName || typeof userName !== "string" || !userName.trim()) {
      return alert("Please log in with your name.");
    }
    if (waitingList.some(entry => entry.name === userName)) {
      return alert("Already in waiting list.");
    }

    const entry = { name: userName, joinedAt: Date.now() };
    const updatedList = [...waitingList, entry];
    const ref = doc(db, "stations", station.id);

    await updateDoc(ref, { waitingList: updatedList });
    setWaitingList(updatedList);
    await notifyTeams({ stationId: station.id, status: "Waiting", user: userName });
  };

  const handleLeaveWaitingList = async () => {
    const updatedList = waitingList.filter(entry => entry.name !== userName);
    const ref = doc(db, "stations", station.id);

    await updateDoc(ref, { waitingList: updatedList });
    setWaitingList(updatedList);
    await notifyTeams({ stationId: station.id, status: "LeftWaiting", user: userName });
  };

  const isBookingStation = ["Dudi Station", "Emanuel Station", "Shadi Station", "Yaniv Braver Station"].includes(station.name?.trim());
  const isWaitingListEnabled = ["Station26", "Station27", "Yaniv Braver Station", "Shadi Station"].includes(station.name?.trim());

  
{joinedDuration > 0 && waitingList.some(entry => entry.name === userName) && (
  <div className="mt-2 p-2 bg-blue-100 text-center text-blue-900 font-bold rounded">
    ⌛ You joined the waiting list {Math.floor(joinedDuration / 60)}m {joinedDuration % 60}s ago.
  </div>
)}

{status === "Occupied" && expectedDuration > 0 && elapsed > expectedDuration * 60 && station.user === userName && (
  <div className="mt-2 p-2 bg-red-100 dark:bg-red-700 text-center text-black dark:text-white font-bold rounded">
    ⏰ Your estimated time is over. Please release the station.
  </div>
)}

{waitingList.length > 0 && waitingList[0]?.name === userName && !waitingList[0]?.confirmed && (
  <div className="mt-2 p-2 bg-yellow-100 text-center text-yellow-800 font-bold rounded">
    🚗 You're first in line. Station will be free soon. Get ready to confirm!
  </div>
)}


  
  useEffect(() => {
    const interval = setInterval(() => {
      const first = waitingList[0];
      if (
        first?.name === userName &&
        !first.confirmed &&
        audioEnabled &&
        Date.now() - lastWaitingReminderAt > 300000 // every 5 mins
      ) {
        console.log("🔔 Repeating Teams reminder for first-in-line:", userName);
        notifyTeams({
          stationId: station.id,
          status: "WaitingReminder",
          user: userName,
          duration: 0,
          message: `🔔 ${userName}, you are still first in line at ${station.name}. Please confirm if you're ready.`
        });
        setLastWaitingReminderAt(Date.now());
      }
    }, 30000); // check every 30s

    return () => clearInterval(interval);
  }, [waitingList, userName, audioEnabled, lastWaitingReminderAt]);


return (
    <div className="bg-white rounded-xl shadow p-4">
      
      
<audio id={`overdue-audio-${station.id}`} src="/sounds/release-reminder-friendly.mp3" preload="auto" />
<audio id={`confirm-audio-${station.id}`} src="/sounds/confirm-reminder-gentle.mp3" preload="auto" />


      
      
      
      <div className="text-right text-xs mb-1 flex items-center justify-end gap-3">
        <label className="flex items-center gap-1 text-black dark:text-white">
          <input
            type="checkbox"
            checked={audioEnabled}
            onChange={(e) => {
              setAudioEnabled(e.target.checked);
              localStorage.setItem("audio", e.target.checked);
            }}
          />
          <span className="text-sm">Alert Sound</span>
        </label>
      </div>
    
    
    
    

      <h2 className="font-bold text-xl mb-2 text-center text-black dark:text-white">{station.name || "Unnamed Station"}</h2>

      <div className={`mb-2 p-2 rounded ${status === "Free" ? "bg-green-200 text-black" : "bg-red-200 text-black dark:text-white"} pulse-status`}>
  <strong>Status:</strong> {status}
  {status === "Occupied" && station.user && (
    <span>
      {" ("}
      <span className={station.user === userName ? "font-bold text-black dark:text-white" : "text-black dark:text-white"}>
        {station.user}
      </span>
      {")"}
    </span>
  )}
</div>

{/* ⏰ Overdue Banner for Everyone */}
{status === "Occupied" && expectedDuration > 0 && elapsed > expectedDuration * 60 && (
  <div className="mt-2 p-2 bg-red-100 dark:bg-red-700 text-center text-black dark:text-white font-bold rounded">
    ⏰ <strong>{station.user}</strong> is overdue. Estimated time exceeded. Please release the station.
  </div>
)}

{/* ⏱ Elapsed Time */}
{status === "Occupied" && (
  <>
    <div className="text-sm text-gray-600 mb-1">
      ⏱ {Math.floor(elapsed / 3600)}h {(elapsed % 3600 / 60).toFixed(0)}m {(elapsed % 60)}s
    </div>
    <div className="text-xs text-gray-500">
      ⏳ Expected: {(expectedDuration / 60).toFixed(1)} hour{expectedDuration >= 120 ? "s" : ""}
    </div>
  </>
)}

      {status === "Occupied" && (
        <>
          <div className="text-sm text-gray-600 mb-1">
            ⏱ {Math.floor(elapsed / 3600)}h {(elapsed % 3600 / 60).toFixed(0)}m {(elapsed % 60)}s
          </div>
          <div className="text-xs text-gray-500">
            ⏳ Expected: {(expectedDuration / 60).toFixed(1)} hour{expectedDuration >= 120 ? "s" : ""}
          </div>
        </>
      )}

      {booking && (
        <div className="mt-2 text-sm text-blue-700 bg-blue-100 p-2 rounded">
          <strong>🗓 Available for parking until:</strong><br />
          {new Date(booking.time).toLocaleString()}
          {booking.user === userName && (
            <button
              onClick={handleCancelBooking}
              className="mt-2 bg-red-500 text-white px-3 py-1 rounded hover:bg-red-600 transition"
            >
              Cancel Booking
            </button>
          )}
        </div>
      )}

      {waitingList.length > 0 && (
        <div className="mt-2 text-sm text-black dark:text-white bg-yellow-100 dark:bg-yellow-700 p-3 rounded space-y-2">
          <strong className="block mb-2">🕒 Waiting List:</strong>
          {waitingList.map((entry, idx) => (
            <div
              key={idx}
              className={`flex justify-between items-center p-2 border rounded ${entry.name === userName ? "bg-yellow-200 font-semibold" : "bg-white"}`}
            >
              <span className="text-black dark:text-white">#{idx + 1} {entry.name || "Unknown"}{entry.name === userName ? " (You)" : ""}</span>
              
{entry.notifiedAt && !entry.confirmed ? (
  entry.name === userName ? (
    <div className="flex gap-2 items-center">
      <span className="text-red-600 font-bold">{Math.floor(countdown / 60)}m {countdown % 60}s</span>
      <button
        onClick={handleConfirmTurn}
        className="bg-green-500 text-white px-2 py-1 rounded text-xs hover:bg-green-600"
      >
        Confirm
      </button>
    </div>
  ) : (
    <span>⏳ Awaiting confirmation</span>
  )
) : (
  <span>⏳ Joined</span>
)}

            </div>
          ))}

          {waitingList.some(entry => entry.name === userName) && (
            <button
              className="mt-3 w-full bg-red-500 text-white px-3 py-1 rounded hover:bg-red-600 transition"
              onClick={handleLeaveWaitingList}
            >
              Leave Waiting List
            </button>
          )}
        </div>
      )}

      <div className="flex gap-2 flex-wrap mt-2">
        <button className="bg-green-300 px-3 py-1 rounded" onClick={() => handleStatusChange("Free")}>Free</button>
        <button className="bg-red-300 px-3 py-1 rounded" onClick={() => handleStatusChange("Occupied")}>Occupied</button>

        {isWaitingListEnabled && (
          <button className="bg-yellow-300 px-3 py-1 rounded" onClick={handleJoinWaitingList}>
            Join Waiting List
          </button>
        )}

        {isBookingStation && (
          <button className="bg-blue-300 px-3 py-1 rounded" onClick={() => setShowBooking(true)}>
            Available for Parking dates
          </button>
        )}
      </div>

      {showBooking && (
        <div className="fixed top-0 left-0 w-full h-full bg-black bg-opacity-40 flex items-center justify-center z-50">
          <div className="bg-white p-6 rounded-xl w-96 shadow-xl">
            <h3 className="text-lg font-semibold mb-2">Select a Booking Time</h3>
            <DatePicker
              selected={selectedDate}
              onChange={(date) => setSelectedDate(date)}
              showTimeSelect
              timeFormat="HH:mm"
              timeIntervals={15}
              dateFormat="MMMM d, yyyy h:mm aa"
              className="w-full p-2 border rounded"
            />
            <div className="mt-4 flex gap-2 justify-end">
              <button className="px-4 py-2 bg-green-500 text-white rounded" onClick={handleBookingSubmit}>
                Book
              </button>
              <button className="px-4 py-2 bg-red-400 text-white rounded" onClick={() => setShowBooking(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StationCard;



  const handleConfirmTurn = async () => {
    const updatedList = waitingList.map((entry, idx) => {
      if (idx === 0 && entry.name === userName) {
        return { ...entry, confirmed: true };
      }
      return entry;
    });

    const ref = doc(db, "stations", station.id);
    await updateDoc(ref, { waitingList: updatedList });
    setWaitingList(updatedList);

    await notifyTeams({
      stationId: station.id,
      status: "ConfirmedTurn",
      user: userName,
      duration: 0,
      message: `${userName} has confirmed their turn at ${station.name}.`
    });
  };
