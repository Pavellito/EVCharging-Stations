import React, { useState } from "react";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { useStationLogic } from "../hooks/useStationLogic";
import { GlassCard } from "./ui/GlassCard";
import { ProgressRing } from "./ui/ProgressRing";

// Icons (Simple inline SVG for now)
const IconClock = ({ className }) => (<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" className={className} strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>);
const IconUser = ({ className }) => (<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" className={className} strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>);
const IconCalendar = ({ className }) => (<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" className={className} strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>);

const StationCard = ({ station, user }) => {
  const {
    status,
    expectedDuration,
    timestamp,
    booking,
    waitingList,
    elapsed,
    countdown,
    joinedDuration,
    audioEnabled,
    handleStatusChange,
    handleBookingSubmit,
    handleCancelBooking,
    handleJoinWaitingList,
    handleLeaveWaitingList,
    handleConfirmTurn,
    toggleAudio
  } = useStationLogic(station, user);

  // Local UI state for modals
  const [showBooking, setShowBooking] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date());

  // Derived UI values
  const isOccupied = status === "Occupied";
  const isBookingStation = ["Dudi Station", "Emanuel Station", "Shadi Station", "Yaniv Braver Station"].includes(station.name?.trim());
  const isWaitingListEnabled = ["Station26", "Station27", "Yaniv Braver Station", "Shadi Station"].includes(station.name?.trim());
  const meOnWaitlist = Array.isArray(waitingList) && waitingList.some(e => e.name === (user?.name || ""));

  // Progress Ring Data
  let progress = 0;
  let remainingText = "";
  if (isOccupied && expectedDuration > 0) {
    const totalSeconds = expectedDuration * 60;
    progress = Math.min(100, (elapsed / totalSeconds) * 100);
    const remainingSec = Math.max(0, totalSeconds - elapsed);
    const m = Math.floor(remainingSec / 60);
    remainingText = `${m} min`;
  }

  // Status Colors (Vibrant on White)
  const statusColor =
    status === "Free" ? "text-emerald-600" :
      status === "Occupied" ? "text-red-600" :
        status === "Booking" ? "text-blue-600" : "text-slate-500";

  const statusDot =
    status === "Free" ? "bg-emerald-500 shadow-emerald-500/50" :
      status === "Occupied" ? "bg-red-500 shadow-red-500/50" :
        status === "Booking" ? "bg-blue-500 shadow-blue-500/50" : "bg-slate-400";

  return (
    <GlassCard className="flex flex-col h-full justify-between group">
      {/* Audio Elements */}
      <audio id={`overdue-audio-${station.id}`} src="/sounds/release-reminder-friendly.mp3" preload="auto" />
      <audio id={`confirm-audio-${station.id}`} src="/sounds/confirm-reminder-gentle.mp3" preload="auto" />

      {/* Header */}
      <div className="flex justify-between items-start mb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 tracking-tight">{station.name}</h2>
          <div className="flex items-center gap-2 mt-1">
            <span className={`h-2.5 w-2.5 rounded-full ${statusDot} animate-pulse shadow-sm`}></span>
            <span className={`text-sm font-bold ${statusColor} uppercase tracking-wider`}>{status}</span>
          </div>
        </div>

        {/* Toggle Audio */}
        <button
          onClick={() => toggleAudio(!audioEnabled)}
          className={`p-2 rounded-full transition-colors ${audioEnabled ? 'text-blue-400 bg-blue-500/20' : 'text-slate-600 hover:text-slate-400'}`}
          title="Toggle Notifications"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={audioEnabled ? "M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" : "M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15zM17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2"} /></svg>
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col items-center justify-center py-6">
        {isOccupied ? (
          <div className="relative">
            <ProgressRing progress={progress} radius={80} stroke={6} color="text-red-500" />
            <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-800">
              <span className="text-3xl font-bold tabular-nums">{remainingText}</span>
              <span className="text-xs text-slate-500 font-medium">remaining</span>
            </div>
            {station.user && (
              <div className="mt-4 flex items-center gap-2 text-sm text-slate-600 bg-slate-100 border border-slate-200 px-3 py-1 rounded-full">
                <IconUser className="w-4 h-4 text-slate-400" />
                <span className="font-semibold truncate max-w-[120px]">{station.user}</span>
              </div>
            )}
          </div>
        ) : status === 'Booking' && booking ? (
          <div className="text-center">
            <div className="bg-blue-50 p-4 rounded-full inline-flex mb-4 text-blue-600 shadow-sm">
              <IconCalendar className="w-8 h-8" />
            </div>
            <div className="text-lg font-bold text-slate-800">Booked by {booking.user}</div>
            <div className="text-sm text-slate-500 mt-1 font-medium">Until {new Date(booking.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
          </div>
        ) : (
          <div className="text-center">
            <button
              onClick={() => handleStatusChange("Occupied")}
              className="group relative inline-flex items-center justify-center p-0.5 mb-2 mr-2 overflow-hidden text-sm font-medium text-white rounded-lg bg-gradient-to-br from-teal-400 to-lime-500 group-hover:from-teal-300 group-hover:to-lime-400 focus:ring-4 focus:outline-none focus:ring-lime-200 shadow-lg shadow-lime-500/30"
            >
              <span className="relative px-8 py-4 transition-all ease-in duration-75 bg-slate-900 rounded-md group-hover:bg-opacity-0 font-bold text-lg">
                Start Charging
              </span>
            </button>
            <p className="text-xs text-slate-400 mt-2 font-medium">Available for immediate use</p>
          </div>
        )}
      </div>

      {/* Footer / Actions */}
      <div className="mt-4 space-y-2">
        {/* Waitlist Section */}
        {isWaitingListEnabled && (
          <div className="bg-white/5 rounded-xl p-3 border border-white/5">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-semibold text-slate-400 uppercase">Waitlist ({waitingList.length})</span>
              {meOnWaitlist ? (
                <button onClick={handleLeaveWaitingList} className="text-xs text-red-400 font-medium hover:underline">Leave</button>
              ) : (
                <button onClick={handleJoinWaitingList} className="text-xs text-blue-400 font-medium hover:underline">Join</button>
              )}
            </div>
            {waitingList.length > 0 && (
              <div className="flex -space-x-2 overflow-hidden py-1">
                {waitingList.slice(0, 5).map((u, i) => (
                  <div key={i} title={u.name} className="inline-block h-6 w-6 rounded-full ring-2 ring-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-300 bg-slate-700">
                    {u.name.charAt(0)}
                  </div>
                ))}
              </div>
            )}
            {/* Confirmation Action for first user */}
            {countdown !== null && countdown > 0 && waitingList[0]?.name === user?.name && !waitingList[0]?.confirmed && (
              <div className="mt-2 animate-bounce">
                <button onClick={handleConfirmTurn} className="w-full py-1.5 bg-green-500 hover:bg-green-600 text-white text-sm rounded-lg font-medium shadow-lg transition-transform transform active:scale-95">
                  Confirm Turn ({Math.floor(countdown / 60)}:{(countdown % 60).toString().padStart(2, '0')})
                </button>
              </div>
            )}
          </div>
        )}

        {/* Primary Action Button Bar */}
        <div className="grid grid-cols-2 gap-2">
          {isOccupied && (
            <button onClick={() => handleStatusChange("Free")} className="col-span-2 py-2 px-4 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-sm font-bold shadow-sm transition-all hover:shadow-md">
              Stop Charging
            </button>
          )}
          {isBookingStation && (
            <button onClick={() => setShowBooking(true)} className="py-2 px-4 bg-slate-50 border border-slate-200 hover:bg-slate-100 text-slate-600 rounded-xl text-xs font-bold shadow-sm transition-all">
              Calendar
            </button>
          )}
          {status === 'Booking' && (
            <button onClick={handleCancelBooking} className="py-2 px-4 bg-red-50 border border-red-100 hover:bg-red-100 text-red-600 rounded-xl text-xs font-bold shadow-sm transition-all">
              Cancel
            </button>
          )}
        </div>
      </div>

      {/* Modals */}
      {showBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm animate-in fade-in zoom-in duration-200">
            <h3 className="text-lg font-bold text-gray-900 mb-4">Book a Time</h3>
            <DatePicker
              selected={selectedDate}
              onChange={(d) => setSelectedDate(d)}
              showTimeSelect
              timeFormat="HH:mm"
              timeIntervals={15}
              dateFormat="MMMM d, yyyy h:mm aa"
              className="w-full p-3 border border-gray-200 rounded-xl mb-6 focus:ring-2 focus:ring-blue-500 outline-none"
            />
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowBooking(false)}
                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => { handleBookingSubmit(selectedDate); setShowBooking(false); }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium shadow-lg shadow-blue-500/30 transition-all"
              >
                Confirm Booking
              </button>
            </div>
          </div>
        </div>
      )}
    </GlassCard>
  );
};

export default StationCard;
