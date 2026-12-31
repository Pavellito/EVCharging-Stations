import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { useStationLogic } from "../hooks/useStationLogic";
import { useCardTilt } from "../hooks/useCardTilt";
import { useI18n } from "../i18n";
import "./StationCard.css";
import { Confetti } from "./Confetti";
import { GlassCard } from "./ui/GlassCard";
import { ProgressRing } from "./ui/ProgressRing";
import { CAR_BRANDS } from "./ProfileSettings";

// Icons (Simple inline SVG for now)
const IconClock = ({ className }) => (<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" className={className} strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>);
const IconUser = ({ className }) => (<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" className={className} strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>);
const IconCalendar = ({ className }) => (<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" className={className} strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>);
const IconWrench = ({ className }) => (<svg fill="none" viewBox="0 0 24 24" stroke="currentColor" className={className} strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>);

const StationCard = ({ station, user, avgSessionMin = 60, autoStart = false, onAutoStartConsumed }) => {
  const { t } = useI18n();
  const tilt = useCardTilt();
  const {
    status,
    expectedDuration,
    timestamp,
    booking,
    waitingList,
    bookings,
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
    handleScheduleBooking,
    handleCancelScheduledBooking,
    handleExtendSession,
    handleSetEta,
    handleClearEta,
    handleSnoozeOverdue,
    toggleAudio
  } = useStationLogic(station, user);

  const isMyActiveSession = status === "Occupied" && station.user === user?.name;

  // Local UI state for modals
  const [showBooking, setShowBooking] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date(Date.now() + 30 * 60_000));
  const [selectedDuration, setSelectedDuration] = useState(60); // minutes
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [pickerDuration, setPickerDuration] = useState(() => {
    const saved = Number(localStorage.getItem("lastChargeDuration"));
    return Number.isFinite(saved) && saved > 0 ? saved : 60;
  });
  const [customHours, setCustomHours] = useState("");
  const [showConfetti, setShowConfetti] = useState(false);

  // Home's "Start" hands off to this card rather than duplicating the start
  // path, which owns the confirmed-turn and active-booking guards, the car
  // lookup and the waitlist pop. It asks; the picker opens here.
  useEffect(() => {
    if (!autoStart) return;
    setShowStartPicker(true);
    onAutoStartConsumed?.();
  }, [autoStart, onAutoStartConsumed]);

  // Filter upcoming bookings (end is in the future)
  const upcomingBookings = (bookings || [])
    .filter((b) => b.end > Date.now())
    .sort((a, b) => a.start - b.start);

  // Fallback: fetch car info from user profile if not on station doc
  const [fetchedCar, setFetchedCar] = useState({ brand: "", model: "" });
  useEffect(() => {
    if (!station.user || station.userCarBrand) { setFetchedCar({ brand: "", model: "" }); return; }
    getDoc(doc(db, "users", station.user)).then((snap) => {
      if (snap.exists()) {
        const d = snap.data();
        setFetchedCar({ brand: d.carBrand || "", model: d.carModel || "" });
      }
    }).catch(() => {});
  }, [station.user, station.userCarBrand]);

  // Resolved car info: if station has brand, use station fields; otherwise use fetched profile
  const carBrand = station.userCarBrand || fetchedCar.brand;
  const carModel = station.userCarBrand ? (station.userCar || "") : fetchedCar.model;

  // Derived UI values
  const isOccupied = status === "Occupied";
  // Single source for "past its slot" — was recomputed inline in three places.
  const isOverdue = isOccupied && expectedDuration > 0 && elapsed > expectedDuration * 60;
  const isBookingStation = ["Dudi Station", "Emanuel Station", "Shadi Station", "Yaniv Braver Station"].includes(station.name?.trim());
  const isWaitingListEnabled = ["Yaniv Braver Station", "Shadi Station"].includes(station.name?.trim())
    || /2[67]$/.test(station.name?.trim() || "");  // numbered stations 26 and 27
  const meOnWaitlist = Array.isArray(waitingList) && waitingList.some(e => e.name === (user?.name || ""));
  const firstInLine  = Array.isArray(waitingList) && waitingList[0];
  const reservedHolder = firstInLine && (firstInLine.notifiedAt || firstInLine.confirmed) ? firstInLine : null;
  const reservedForMe   = reservedHolder?.name === (user?.name || "");
  const reservedForOther = reservedHolder && !reservedForMe;

  // Progress Ring Data
  let progress = 0;
  let remainingText = "";
  let remainingMin = 0;
  if (isOccupied && expectedDuration > 0) {
    const totalSeconds = expectedDuration * 60;
    progress = Math.min(100, (elapsed / totalSeconds) * 100);
    const remainingSec = Math.max(0, totalSeconds - elapsed);
    const m = Math.floor(remainingSec / 60);
    remainingMin = m;
    remainingText = `${m} min`;
  }

  // Wait-time prediction: remaining on current session + (queue ahead × avg session)
  const queueAheadOfMe = (() => {
    if (!Array.isArray(waitingList) || waitingList.length === 0) return 0;
    const myIdx = waitingList.findIndex((e) => e.name === (user?.name || ""));
    return myIdx === -1 ? waitingList.length : myIdx;
  })();
  const estimatedWaitMin = isOccupied
    ? remainingMin + queueAheadOfMe * avgSessionMin
    : queueAheadOfMe * avgSessionMin;

  const isMaintenance = status === "Maintenance";

  // Next booking that has not started yet. Used to warn before someone starts
  // a long session on a station that is spoken for shortly.
  const nextBooking = upcomingBookings.find((b) => b.start > Date.now());
  const nextBookingIn = nextBooking ? Math.round((nextBooking.start - Date.now()) / 60_000) : null;

  // Status colours.
  //
  // Occupied used to be red — the same red as overdue. Occupied is the normal
  // state of a working charger, so colouring it as an alarm meant the one card
  // that genuinely needed someone to act did not stand out from the ones that
  // were simply in use. Charging is now blue; red is spent only on overdue.
  const statusColor =
    isOverdue ? "text-red-600" :
      status === "Free" ? "text-emerald-600" :
        status === "Occupied" ? "text-sky-600" :
          status === "Booking" ? "text-indigo-600" :
            isMaintenance ? "text-slate-500" : "text-slate-500";

  const statusDot =
    isOverdue ? "bg-red-500 shadow-red-500/50" :
      status === "Free" ? "bg-emerald-500 shadow-emerald-500/50" :
        status === "Occupied" ? "bg-blue-500 shadow-blue-500/50" :
          status === "Booking" ? "bg-indigo-500 shadow-indigo-500/50" :
            isMaintenance ? "bg-slate-400" : "bg-slate-400";

  // "Quiet" = free, nobody queued, nothing booked, working fine. The most
  // common card in the office by far, and the one with the least to say — so
  // it collapses instead of reserving a full card's worth of space to print
  // "Available for immediate use" and "No one waiting" underneath a green
  // FREE badge that already said both.
  const isQuiet =
    status === "Free" && !isMaintenance && waitingList.length === 0 &&
    !nextBooking && !reservedForOther && !reservedForMe;

  // Z depth encodes priority: overdue nearest, out-of-service behind the plane.
  const depthClass =
    isMaintenance ? "depth-down" :
      isOverdue ? "depth-overdue" :
        isOccupied ? "depth-charging" : "depth-free";

  return (
    <div className="h-full card-stage">
      <Confetti active={showConfetti} onDone={() => setShowConfetti(false)} />
      <div
        ref={tilt.ref}
        onPointerMove={tilt.onPointerMove}
        onPointerLeave={tilt.onPointerLeave}
        className={`card-3d card-glow ${depthClass}`}
      >
      <GlassCard className={`card-spec flex flex-col h-full justify-between transition-shadow duration-500 hover:shadow-2xl hover:shadow-blue-500/20 ${isQuiet ? "!p-4" : ""}`}>
        {/* Audio Elements */}
        <audio id={`overdue-audio-${station.id}`} src="/sounds/release-reminder-friendly.mp3" preload="auto" />
        <audio id={`confirm-audio-${station.id}`} src="/sounds/confirm-reminder-gentle.mp3" preload="auto" />

        {/* Header */}
        <div className="flex justify-between items-start mb-4">
          <div>
            <h2 className="text-xl font-bold text-slate-800 tracking-tight">{station.name}</h2>
            <div className="flex items-center gap-2 mt-1">
              <span className={`h-2.5 w-2.5 rounded-full ${statusDot} animate-pulse shadow-sm`}></span>
              <span className={`text-sm font-bold ${statusColor} uppercase tracking-wider`}>{t(`status.${status}`)}</span>
            </div>
          </div>

          {/* Toggle Audio */}
          <button
            onClick={() => toggleAudio(!audioEnabled)}
            className={`p-2 rounded-full transition-colors ${audioEnabled ? 'text-blue-400 bg-blue-500/20' : 'text-slate-600 hover:text-slate-500'}`}
            title="Toggle Notifications"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={audioEnabled ? "M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" : "M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15zM17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2"} /></svg>
          </button>
        </div>

        {/* Main Content Area */}
        <div className={`flex-1 flex flex-col items-center justify-center ${isQuiet ? "py-3" : "py-6"}`}>
          {isOccupied ? (
            <div className="relative">
              {/* Overdue Check */}
              {elapsed > expectedDuration * 60 ? (
                <div className="flex flex-col items-center justify-center animate-pulse">
                  <div className="w-24 h-24 rounded-full bg-red-500/20 flex items-center justify-center mb-2 shadow-[0_0_30px_rgba(239,68,68,0.6)]">
                    <span className="text-4xl">⚠️</span>
                  </div>
                  <h3 className="text-red-500 font-black text-xl tracking-tighter uppercase animate-bounce">{t("card.releaseCable")}</h3>
                  <p className="text-xs text-red-600 font-bold mt-1">{t("card.timeExceeded")}</p>
                </div>
              ) : (
                <>
                  <div className="relative" style={{ width: 160, height: 160 }}>
                    <ProgressRing progress={progress} radius={80} stroke={6} color="text-red-500" />
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-800">
                      <span className="text-3xl font-bold tabular-nums">{remainingText}</span>
                      <span className="text-xs text-slate-500 font-medium">{t("card.remaining")}</span>
                    </div>
                  </div>
                </>
              )}

              {station.user && (
                <div className="mt-4 flex flex-col items-center gap-1.5 mx-auto w-fit">
                  <div className="flex items-center gap-2 text-sm text-slate-600 bg-slate-100 border border-slate-200 px-3 py-1 rounded-full">
                    {station.userAvatarEmoji || station.userAvatarColor ? (
                      <span
                        className="inline-flex w-5 h-5 rounded-full items-center justify-center text-[10px] font-bold text-white"
                        style={{ background: station.userAvatarColor || "rgb(71 85 105)" }}
                      >
                        {station.userAvatarEmoji || station.user.charAt(0).toUpperCase()}
                      </span>
                    ) : (
                      <IconUser className="w-4 h-4 text-slate-500" />
                    )}
                    <span className="font-semibold truncate max-w-[120px]">{station.user}</span>
                  </div>
                  {carBrand && (() => {
                    const brand = CAR_BRANDS.find(b => b.id === carBrand);
                    return brand ? (
                      <div className="flex items-center gap-2.5">
                        <div
                          className="w-9 h-9 rounded-full flex items-center justify-center overflow-hidden shadow-md ring-2 ring-white"
                          style={{ backgroundColor: brand.bg }}
                        >
                          {brand.logo ? (
                            <img src={brand.logo} alt={brand.name} className="w-6 h-6 object-contain" style={{ filter: brand.logoFilter }} loading="lazy" />
                          ) : (
                            <span className="text-white font-bold text-[11px]">{brand.name.slice(0, 2).toUpperCase()}</span>
                          )}
                        </div>
                        <span className="text-sm text-slate-600 font-semibold">
                          {brand.name}{carModel ? ` ${carModel}` : ''}
                        </span>
                      </div>
                    ) : carModel ? (
                      <span className="text-xs text-slate-500 font-medium">{carModel}</span>
                    ) : null;
                  })()}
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
          ) : isMaintenance ? (
            /* Out of service. Previously fell through to the "Free" branch and
               offered Start Charging on a station flagged as broken. */
            <div className="text-center">
              <div className="bg-amber-50 p-4 rounded-full inline-flex mb-3 text-amber-600 shadow-sm">
                <IconWrench className="w-8 h-8" />
              </div>
              <div className="text-lg font-bold text-slate-800">{t("card.outOfService")}</div>
              <div className="text-xs text-amber-600 font-semibold mt-1">{t("card.maintenanceNote")}</div>
            </div>
          ) : reservedForOther ? (
            <div className="text-center">
              <div className="bg-amber-50 p-4 rounded-full inline-flex mb-3 text-amber-600 shadow-sm">
                <IconClock className="w-8 h-8" />
              </div>
              <div className="text-lg font-bold text-slate-800">{t("card.reservedFor", { name: reservedHolder.name })}</div>
              <div className="text-xs text-amber-600 font-semibold mt-1">
                {reservedHolder.confirmed ? t("card.confirmed") : t("card.awaitingConfirm")}
              </div>
            </div>
          ) : (
            <div className="text-center">
              <button
                onClick={() => setShowStartPicker(true)}
                className={`group/btn relative inline-flex items-center justify-center overflow-hidden rounded-xl font-bold tracking-tight text-[#04140E] bg-gradient-to-br from-emerald-300 via-teal-300 to-lime-300 shadow-lg shadow-emerald-500/25 hover:shadow-emerald-400/40 hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0C121C] transition-all active:scale-[0.98] ${isQuiet ? "px-6 py-2.5 text-[15px]" : "px-8 py-3.5 text-lg"}`}
              >
                {/* Sheen sweeping across on hover — the only motion on a free
                    card, so it reads as "this is the thing to press". */}
                <span className="absolute inset-0 -translate-x-full group-hover/btn:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
                <span className="relative">
                  {reservedForMe ? t("card.startMyTurn") : t("card.startCharging")}
                </span>
              </button>
              {/* The green FREE badge already says "available". Printing it
                  again under every button was three signals for one fact. */}
              {!isQuiet && (
                <p className="text-xs text-slate-500 mt-2 font-medium">
                  {reservedForMe ? t("card.yourTurn") : t("card.available")}
                </p>
              )}
              {/* A station can be Free now and booked shortly. Without this you
                  could start a 4h session on a charger someone reserved for
                  40 minutes' time and only find out from the conflict. */}
              {nextBooking && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-3 py-1">
                  <IconCalendar className="w-3.5 h-3.5" />
                  {t("card.bookedIn", {
                    name: nextBooking.user,
                    time: new Date(nextBooking.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                    mins: nextBookingIn,
                  })}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer / Actions */}
        <div className="mt-auto space-y-3 w-full">

          {/* An empty queue on a free charger is worth one line, not a panel.
              Collapses to a single link; the full panel returns the moment
              there is actually something to show. */}
          {isQuiet && (
            <button
              onClick={handleJoinWaitingList}
              className="w-full text-[11px] font-bold uppercase tracking-wide text-slate-500 hover:text-blue-600 py-1 transition-colors"
            >
              {t("card.join")}
            </button>
          )}

          {/* Waitlist. Hidden while out of service - queueing for a charger
              nobody can use just strands people in a line that will not move. */}
          {!isMaintenance && !isQuiet && (
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
            <div className="flex justify-between items-center mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">{t("card.waitlist")} ({waitingList.length})</span>
                {(isOccupied || waitingList.length > 0) && estimatedWaitMin > 0 && (
                  <span className="text-[10px] font-bold text-blue-600 bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded-full">
                    ~{estimatedWaitMin < 60 ? `${estimatedWaitMin}m` : `${(estimatedWaitMin / 60).toFixed(1)}h`} wait
                  </span>
                )}
              </div>
              {meOnWaitlist ? (
                <button onClick={handleLeaveWaitingList} className="text-xs text-red-500 font-bold hover:bg-red-50 px-2 py-1 rounded transition-colors">
                  {t("card.leave")}
                </button>
              ) : (
                <button onClick={handleJoinWaitingList} className="text-xs text-blue-600 font-bold hover:bg-blue-50 px-2 py-1 rounded transition-colors">
                  {t("card.join")}
                </button>
              )}
            </div>

            {/* Waitlist Names */}
            <div className="flex flex-col gap-1 min-h-[24px]">
              {waitingList.length === 0 ? (
                <span className="text-[10px] text-slate-500 italic">{t("card.noOneWaiting")}</span>
              ) : (
                <div className="flex flex-col gap-1">
                  {waitingList.slice(0, 5).map((u, i) => {
                    const etaLeftMs = u.etaAt ? u.etaAt - Date.now() : 0;
                    const etaActive = etaLeftMs > 0;
                    const etaLeftMin = Math.ceil(etaLeftMs / 60_000);
                    return (
                      <div key={i} className="flex items-center gap-2">
                        <div
                          className="inline-flex h-5 w-5 shrink-0 rounded-full items-center justify-center text-[9px] font-bold text-white shadow-sm"
                          style={{
                            background: u.avatarColor
                              ? u.avatarColor
                              : "linear-gradient(to bottom right, rgb(71 85 105), rgb(30 41 59))"
                          }}
                        >
                          {u.avatarEmoji || u.name.charAt(0)}
                        </div>
                        <span className="text-xs text-slate-600 font-medium truncate flex-1">{u.name}</span>
                        {etaActive && (
                          <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full">
                            🚶 ETA {etaLeftMin}m
                          </span>
                        )}
                      </div>
                    );
                  })}
                  {waitingList.length > 5 && (
                    <span className="text-[10px] text-slate-500 ml-7">+{waitingList.length - 5} more</span>
                  )}
                </div>
              )}
            </div>

            {/* My ETA chips (only when I'm on the waitlist) */}
            {meOnWaitlist && (() => {
              const me = waitingList.find((e) => e.name === user?.name);
              const etaLeftMs = me?.etaAt ? me.etaAt - Date.now() : 0;
              const etaActive = etaLeftMs > 0;
              return (
                <div className="mt-2 flex items-center gap-1">
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wide mr-1">{t("eta.label")}</span>
                  {[2, 5, 10].map((m) => (
                    <button
                      key={m}
                      onClick={() => handleSetEta(m)}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors ${
                        etaActive && me?.etaMinutes === m
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-slate-50 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                  {etaActive && (
                    <button
                      onClick={handleClearEta}
                      className="text-[10px] font-bold text-slate-500 hover:text-red-500 px-1.5 py-0.5"
                    >
                      {t("eta.clear")}
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Confirmation Action */}
            {countdown !== null && countdown > 0 && waitingList[0]?.name === user?.name && !waitingList[0]?.confirmed && (
              <div className="mt-2 animate-bounce">
                <button onClick={handleConfirmTurn} className="w-full py-2 bg-emerald-500 hover:bg-emerald-600 text-white text-xs rounded-lg font-bold shadow-md transition-transform transform active:scale-95 flex items-center justify-center gap-1">
                  <span>{t("card.confirmTurn")}</span>
                  <span className="bg-emerald-700/30 px-1.5 rounded text-[10px]">{Math.floor(countdown / 60)}:{(countdown % 60).toString().padStart(2, '0')}</span>
                </button>
              </div>
            )}
          </div>
          )}

          {/* Action Buttons Grid */}
          <div className="grid grid-cols-2 gap-2">
            {/* Calendar Button - Styled as Outline User-friendly pill */}
            {isBookingStation && (
              <button
                onClick={() => setShowBooking(true)}
                className="col-span-1 relative flex items-center justify-center gap-2 py-2 px-3 bg-slate-50 border border-slate-200 hover:bg-slate-50 hover:border-blue-300 text-slate-600 rounded-xl text-xs font-bold shadow-sm transition-all group/cal"
              >
                <IconCalendar className="w-4 h-4 text-slate-500 group-hover/cal:text-blue-500 transition-colors" />
                <span>{t("card.bookTime")}</span>
                {upcomingBookings.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-blue-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                    {upcomingBookings.length}
                  </span>
                )}
              </button>
            )}

            {/* Cancel Booking */}
            {status === 'Booking' && (
              <button onClick={handleCancelBooking} className="col-span-1 py-2 px-3 bg-slate-50 border border-red-100 hover:bg-red-50 text-red-500 rounded-xl text-xs font-bold shadow-sm transition-all">
                {t("card.cancel")}
              </button>
            )}

            {/* Extend Session (only for the current charging user) */}
            {isMyActiveSession && (
              <div className="col-span-2 flex gap-2">
                <button
                  onClick={() => handleExtendSession(15)}
                  className="flex-1 py-2 px-2 bg-slate-50 border border-amber-200 hover:bg-amber-50 text-amber-700 rounded-xl text-xs font-bold shadow-sm transition-all"
                >
                  {t("card.extend15")}
                </button>
                <button
                  onClick={() => handleExtendSession(30)}
                  className="flex-1 py-2 px-2 bg-slate-50 border border-amber-200 hover:bg-amber-50 text-amber-700 rounded-xl text-xs font-bold shadow-sm transition-all"
                >
                  {t("card.extend30")}
                </button>
                <button
                  onClick={() => handleExtendSession(60)}
                  className="flex-1 py-2 px-2 bg-slate-50 border border-amber-200 hover:bg-amber-50 text-amber-700 rounded-xl text-xs font-bold shadow-sm transition-all"
                >
                  {t("card.extend60")}
                </button>
              </div>
            )}

            {/* Snooze (only when I'm overdue) */}
            {isMyActiveSession && elapsed > expectedDuration * 60 && (
              <button
                onClick={() => handleSnoozeOverdue(5)}
                className="col-span-2 py-2 px-3 bg-slate-50 border border-slate-200 hover:bg-slate-50 text-slate-600 rounded-xl text-xs font-bold shadow-sm transition-all flex items-center justify-center gap-1.5"
                title="Suppress the next reminder for 5 minutes"
              >
                {t("card.snooze")}
              </button>
            )}

            {/* Stop Charging */}
            {isOccupied && (
              <button
                onClick={() => { if (isMyActiveSession) setShowConfetti(true); handleStatusChange("Free"); }}
                className="col-span-2 py-2 px-4 bg-slate-50 border border-red-200 hover:bg-red-50 text-red-600 rounded-xl text-sm font-bold shadow-sm transition-all"
              >
                {t("card.stopCharging")}
              </button>
            )}
          </div>
        </div>

        {/* Modals.
            Portalled to document.body, and they have to be: .card-3d applies a
            transform, which makes the card the containing block for any
            position:fixed descendant. Rendered in place, the duration picker was
            not a full-screen modal at all — it was a panel the size of the card,
            clipped by its overflow-hidden, with the title cut off and Start
            unreachable. So "Start charging" appeared to do nothing. */}
        {showStartPicker && createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm animate-in fade-in zoom-in duration-200">
              <h3 className="text-lg font-bold text-slate-800 mb-1">{t("dur.title")}</h3>
              <p className="text-xs text-slate-500 mb-4">{station.name}</p>

              <div className="grid grid-cols-3 gap-2 mb-3">
                {[30, 60, 90, 120, 150, 180].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => { setPickerDuration(m); setCustomHours(""); }}
                    className={`py-3 rounded-xl text-sm font-bold border transition-all ${pickerDuration === m && !customHours
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-md"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:border-emerald-300"}`}
                  >
                    {m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${(m / 60).toFixed(1)} h`}
                  </button>
                ))}
              </div>

              <label className="block text-xs font-bold text-slate-500 mb-1 uppercase tracking-wide">{t("dur.custom")}</label>
              <input
                type="number"
                step="0.25"
                min="0.25"
                max="8"
                placeholder={t("dur.customPh")}
                value={customHours}
                onChange={(e) => setCustomHours(e.target.value)}
                className="w-full p-2 border border-slate-200 rounded-lg mb-5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
              />

              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setShowStartPicker(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition-colors"
                >
                  {t("dur.cancel")}
                </button>
                <button
                  onClick={() => {
                    const customMin = customHours ? parseFloat(customHours) * 60 : NaN;
                    const finalMin = Number.isFinite(customMin) && customMin > 0 ? customMin : pickerDuration;
                    setShowStartPicker(false);
                    handleStatusChange("Occupied", finalMin);
                  }}
                  className="px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-lg font-bold shadow-lg shadow-emerald-500/30 transition-all"
                >
                  {t("dur.start")}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {showBooking && createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-md animate-in fade-in zoom-in duration-200">
              <h3 className="text-lg font-bold text-slate-800 mb-1">{t("book.title")}</h3>
              <p className="text-xs text-slate-500 mb-4">{station.name}</p>

              {/* Existing upcoming bookings */}
              {upcomingBookings.length > 0 && (
                <div className="mb-4 max-h-32 overflow-y-auto bg-slate-50 rounded-xl p-2 border border-slate-200">
                  <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1 px-1">{t("book.upcoming")}</div>
                  {upcomingBookings.map((b) => {
                    const isMine = b.user === user?.name;
                    return (
                      <div key={b.id} className="flex items-center justify-between text-xs py-1 px-1">
                        <span className="text-slate-700">
                          <span className="font-semibold">{b.user}</span>
                          <span className="text-slate-500"> · {new Date(b.start).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} → {new Date(b.end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                        </span>
                        {isMine && (
                          <button
                            onClick={() => handleCancelScheduledBooking(b.id)}
                            className="text-[10px] text-red-500 hover:bg-red-50 px-1.5 py-0.5 rounded font-bold"
                          >
                            {t("book.cancel")}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wide">{t("book.startTime")}</label>
              <DatePicker
                selected={selectedDate}
                onChange={(d) => setSelectedDate(d)}
                showTimeSelect
                timeFormat="HH:mm"
                timeIntervals={15}
                minDate={new Date()}
                dateFormat="MMMM d, yyyy h:mm aa"
                className="w-full p-3 border border-slate-200 rounded-xl mb-4 focus:ring-2 focus:ring-blue-500 outline-none"
              />

              <label className="block text-xs font-bold text-slate-600 mb-1 uppercase tracking-wide">{t("book.duration")}</label>
              <div className="grid grid-cols-5 gap-2 mb-6">
                {[30, 60, 90, 120, 180].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSelectedDuration(m)}
                    className={`py-2 rounded-lg text-xs font-bold border transition-all ${selectedDuration === m
                      ? "bg-blue-600 text-white border-blue-600 shadow-md"
                      : "bg-slate-50 text-slate-600 border-slate-200 hover:border-blue-300"}`}
                  >
                    {m < 60 ? `${m}m` : `${m / 60}h`}
                  </button>
                ))}
              </div>

              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setShowBooking(false)}
                  className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-medium transition-colors"
                >
                  {t("book.close")}
                </button>
                <button
                  onClick={async () => {
                    const result = await handleScheduleBooking(selectedDate, selectedDuration);
                    if (result?.ok) setShowBooking(false);
                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium shadow-lg shadow-blue-500/30 transition-all"
                >
                  {t("book.schedule")}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      </GlassCard>
      </div>
    </div>
  );
};

export default StationCard;
