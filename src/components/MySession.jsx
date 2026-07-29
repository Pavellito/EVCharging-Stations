import React, { useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { useStationLogic } from "../hooks/useStationLogic";
import { useI18n } from "../i18n";
import { CAR_BRANDS, CAR_COLORS } from "./ProfileSettings";

const MS_MIN = 60_000;
const clock = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** "1:15" — hours:minutes, the handoff's format for the big numeral. */
const hm = (totalMin) => {
  const m = Math.max(0, Math.round(totalMin));
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
};

/**
 * The escalation ladder, in minutes past the booked end. Mirrors tierFor() in
 * netlify/functions/lib/sessionCore.js — if that changes, change this. Shown
 * *before* it fires, which is the whole point: at 21 minutes left there is still
 * time to extend or come back, and at 21 minutes over there is not.
 */
const LADDER = [
  { at: 0,  key: "session.stepReminder" },
  { at: 10, key: "session.stepChannel" },
  { at: 20, key: "session.stepWaiters" },
];

/** Under this many minutes left, the screen stops being calm. */
const ENDING_SOON_MIN = 15;

/**
 * My session — replaces the occupied branch of StationCard and its ProgressRing
 * with a dedicated screen, per handoff 1d, in the "what happens next" direction.
 *
 * The screen exists because the controls that matter while you are plugged in
 * (extend, release) were buried inside one card in a grid of six. It is built
 * around a forecast rather than a stopwatch: the axis carries the session, and
 * under it are the exact times at which other people start hearing about it. An
 * overrun is not a surprise if the schedule was on screen the whole time — and
 * naming who gets told is the strongest nudge available that is also true.
 */
export const MySession = ({ station, user, onBack }) => {
  const { t } = useI18n();
  const {
    elapsed, expectedDuration, waitingList, bookings,
    handleExtendSession, handleStatusChange,
  } = useStationLogic(station, user);

  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const startedAt   = station.timestamp;
  const bookedMin   = Number(expectedDuration) || 0;
  const endsAt      = startedAt + bookedMin * MS_MIN;
  const elapsedMin  = elapsed / 60;
  const isOverdue   = now > endsAt;
  const leftMin     = Math.max(0, (endsAt - now) / MS_MIN);
  const overMin     = Math.max(0, (now - endsAt) / MS_MIN);
  const pct         = bookedMin > 0 ? Math.min(100, (elapsedMin / bookedMin) * 100) : 0;
  const endingSoon  = !isOverdue && leftMin <= ENDING_SOON_MIN;

  const waiters = Array.isArray(waitingList) ? waitingList : [];
  const waiterNames = waiters.map((w) => w.name).filter(Boolean);

  // One accent for the whole screen, chosen by how much trouble the session is
  // in. Sky while there is time, amber in the last quarter hour, red once it is
  // somebody else's problem — the old screen looked identical at 90 minutes left
  // and at 2.
  const tone = isOverdue
    ? { text: "text-red-600", dot: "bg-red-500", fill: "bg-red-600", track: "bg-red-100", border: "border-red-200" }
    : endingSoon
      ? { text: "text-amber-700", dot: "bg-amber-500", fill: "bg-amber-500", track: "bg-slate-100", border: "border-amber-200" }
      : { text: "text-sky-700", dot: "bg-sky-500", fill: "bg-sky-500", track: "bg-slate-100", border: "border-slate-200" };

  // The next booking that starts after this session was due to end. Extending
  // past it would create the conflict handleScheduleBooking already rejects —
  // today the card offers every preset and only fails on submit.
  const nextBooking = (bookings || [])
    .filter((b) => b.user !== user?.name && b.start > now)
    .sort((a, b) => a.start - b.start)[0] || null;

  const extendConflict = (addMin) =>
    nextBooking ? endsAt + addMin * MS_MIN > nextBooking.start : false;

  const brand = CAR_BRANDS.find(
    (b) => b.name.toLowerCase() === (station.userCarBrand || "").toLowerCase()
  );
  const carColor = CAR_COLORS.find((c) => c.id === station.userCarColor);

  const release = async () => {
    setBusy(true);
    await handleStatusChange("Free");
    setBusy(false);
    onBack?.();
  };

  const PRESETS = [15, 30, 60];
  const blocked = PRESETS.filter(extendConflict);
  const presetLabel = (m) => (m === 60 ? t("card.extend60") : `+${m} min`);

  // Where "now" sits on the axis. Clamped off both ends so the marker stays
  // inside the track and legible against the caps.
  const nowPct = Math.min(96, Math.max(4, pct));

  return (
    <div className="flex flex-col gap-3 max-w-lg">
      {/* Title row. The queue rides up here: it is context for everything below,
          not a footnote to the countdown. */}
      <div className="flex items-center gap-2 -ml-1">
        <button
          onClick={onBack}
          aria-label={t("session.back")}
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
        >
          <ChevronLeft size={20} strokeWidth={2} className="rtl:rotate-180" />
        </button>
        <h2 className="text-[17px] font-bold text-slate-900 flex-1 truncate">{station.name}</h2>
        {waiters.length > 0 && (
          <div className="flex items-center flex-shrink-0" aria-label={t("session.waitingAfter", { n: waiters.length })}>
            {waiters.slice(0, 3).map((w, i) => (
              <span
                key={i}
                title={w.name}
                className="w-[26px] h-[26px] rounded-full grid place-items-center text-[10px]
                           font-bold text-white ring-2 ring-[#F4F6F8] -ms-2 first:ms-0"
                style={{ background: w.avatarColor || "#64748B" }}
              >
                {w.avatarEmoji || (w.name || "?").charAt(0).toUpperCase()}
              </span>
            ))}
            {waiters.length > 3 && (
              <span className="text-[11px] font-bold text-slate-500 ms-1.5">+{waiters.length - 3}</span>
            )}
          </div>
        )}
      </div>

      {/* ── The session, and what happens next ─────────────────────────────── */}
      <section className={`flex-shrink-0 bg-white rounded-[20px] p-5 flex flex-col gap-4 border ${tone.border}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {/* The only looping animation on the screen. */}
            <span className={`w-[7px] h-[7px] rounded-full motion-safe:animate-pulse ${tone.dot}`} />
            <span className={`text-[11px] font-bold uppercase tracking-[0.09em] ${tone.text}`}>
              {isOverdue ? t("session.overtime") : endingSoon ? t("session.endingSoon") : t("session.charging")}
            </span>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            {waiters.length > 0
              ? t("session.waitingAfter", { n: waiters.length })
              : <>{t("session.started")} <span className="font-data">{clock(startedAt)}</span></>}
          </span>
        </div>

        <div className="flex items-baseline gap-2.5">
          <span className={`font-data text-[52px] leading-none font-bold tracking-[-0.04em]
                           ${isOverdue ? "text-red-600" : "text-slate-900"}`}>
            {isOverdue ? `+${hm(overMin)}` : hm(leftMin)}
          </span>
          <span className="text-[13px] font-semibold text-slate-500">
            {isOverdue ? t("session.ofBooked", { total: hm(bookedMin) })
                       : t("session.leftOf",   { total: hm(bookedMin) })}
          </span>
        </div>

        {/* Time axis: the session from plug-in to due-back, with now on it. The
            same shape the overdue state needs, so one component covers both. */}
        <div className="relative h-[42px]" aria-hidden="true">
          <div className={`absolute inset-x-0 top-[13px] h-2 rounded-full ${tone.track}`} />
          <div
            className={`absolute left-0 top-[13px] h-2 rounded-full transition-[width] duration-200 ${tone.fill}`}
            style={{ width: `${isOverdue ? 100 : pct}%` }}
          />
          {!isOverdue && (
            <span
              className="absolute top-[6px] w-[3px] h-[22px] rounded-sm bg-slate-900"
              style={{ insetInlineStart: `${nowPct}%` }}
            />
          )}
          <span className="absolute top-[28px] start-0 font-data text-[9px] font-bold text-slate-400">
            {clock(startedAt)}
          </span>
          <span className={`absolute top-[28px] end-0 font-data text-[9px] font-bold
                            ${isOverdue ? "text-red-600" : "text-slate-400"}`}>
            {clock(endsAt)}
          </span>
        </div>

        <div className="border-t border-[#EEF2F6] pt-3.5 flex flex-col gap-2">
          {/* Once every rung has fired, the heading is describing the past. */}
          <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-400">
            {now >= endsAt + LADDER[LADDER.length - 1].at * MS_MIN
              ? t("session.alreadySent")
              : isOverdue ? t("session.whatHappensNow") : t("session.ifNotBack")}
          </p>
          {LADDER.map(({ at, key }) => {
            const when = endsAt + at * MS_MIN;
            const done = now >= when;
            return (
              <div key={at} className="flex items-center gap-2.5">
                <span className={`w-[7px] h-[7px] rounded-sm flex-shrink-0
                                  ${done ? "bg-red-600" : at === 0 ? "bg-amber-500" : "bg-red-500"}
                                  ${done ? "" : "opacity-60"}`} />
                <span className={`font-data text-xs font-bold w-[62px] flex-shrink-0 whitespace-nowrap
                                  ${done ? "text-red-600" : "text-slate-900"}`}>
                  {clock(when)}
                </span>
                <span className={`text-xs font-medium ${done ? "text-slate-400 line-through" : "text-slate-500"}`}>
                  {t(key, {
                    names: waiterNames.length
                      ? waiterNames.slice(0, 2).join(t("session.and"))
                      : t("session.everyoneWaiting"),
                  })}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Extend ─────────────────────────────────────────────────────────── */}
      <section className="flex-shrink-0 bg-white rounded-[16px] px-4 py-3.5 flex flex-col gap-2.5
                          border border-slate-200">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-400">
            {t("session.needLonger")}
          </span>
          {/* Says what extending actually does to the schedule above it. */}
          <span className="text-[11px] font-semibold text-slate-500">{t("session.extendMoves")}</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {PRESETS.map((m) => {
            const off = extendConflict(m);
            return (
              <button
                key={m}
                disabled={off}
                onClick={() => handleExtendSession(m)}
                className={`h-[38px] rounded-[10px] text-[12.5px] font-bold border transition-colors
                            active:translate-y-px ${
                  off
                    ? "border-slate-200 text-slate-300 cursor-not-allowed bg-white"
                    : "bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100"
                }`}
              >
                {presetLabel(m)}
              </button>
            );
          })}
        </div>
        {blocked.length > 0 && nextBooking && (
          <p className="text-[11.5px] font-medium text-slate-500 leading-relaxed">
            {t("session.extendConflict", {
              preset: presetLabel(blocked[0]),
              name: nextBooking.user,
              time: clock(nextBooking.start),
            })}
          </p>
        )}
      </section>

      {/* ── Car ────────────────────────────────────────────────────────────── */}
      {(brand || station.userCar) && (
        <section className="flex-shrink-0 bg-white rounded-[16px] px-4 py-3.5 flex items-center gap-3
                            border border-slate-200">
          <div
            className="w-[36px] h-[36px] rounded-full grid place-items-center flex-shrink-0"
            style={{ background: brand?.bg || "#E2E8F0" }}
          >
            {brand
              ? <img src={brand.logo} alt="" className="w-5 h-5 object-contain"
                     style={{ filter: brand.logoFilter }} />
              : <span className="text-sm">🚗</span>}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900 truncate">
              {[station.userCarBrand, station.userCar].filter(Boolean).join(" ")}
            </p>
            <p className="text-xs font-medium text-slate-500 truncate">
              {carColor
                ? `${carColor.label} · ${t("session.defaultCar")}`
                : t("session.defaultCar")}
            </p>
          </div>
        </section>
      )}

      {/* ── Release ────────────────────────────────────────────────────────── */}
      {/* Wording describes the physical act, not the database write. */}
      <button
        onClick={release}
        disabled={busy}
        className="flex-shrink-0 h-[52px] rounded-[14px] bg-red-50 border border-red-200 text-red-600
                   text-[15px] font-bold hover:bg-red-100 disabled:opacity-60
                   transition-colors active:translate-y-px"
      >
        {busy ? t("overdue.releasing") : t("session.release")}
      </button>
    </div>
  );
};

export default MySession;
