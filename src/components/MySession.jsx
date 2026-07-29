import React, { useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { useStationLogic } from "../hooks/useStationLogic";
import { useI18n } from "../i18n";
import { CAR_BRANDS } from "./ProfileSettings";

const MS_MIN = 60_000;
const clock = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** "1:15" — hours:minutes, the handoff's format for the big numeral. */
const hm = (totalMin) => {
  const m = Math.max(0, Math.round(totalMin));
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
};

/**
 * My session — replaces the occupied branch of StationCard and its
 * ProgressRing with a dedicated screen, per handoff 1d.
 *
 * The screen exists because the controls that matter while you are plugged in
 * (extend, release, snooze) were buried inside one card in a grid of six.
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

  const waiters = Array.isArray(waitingList) ? waitingList : [];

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

  const release = async () => {
    setBusy(true);
    await handleStatusChange("Free");
    setBusy(false);
    onBack?.();
  };

  const PRESETS = [15, 30, 60];
  const blocked = PRESETS.filter(extendConflict);

  return (
    <div className="flex flex-col gap-3 max-w-2xl">
      {/* Title row */}
      <div className="flex items-center gap-2 -ml-1">
        <button
          onClick={onBack}
          aria-label={t("session.back")}
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 transition-colors"
        >
          <ChevronLeft size={20} strokeWidth={2} />
        </button>
        <h2 className="text-[17px] font-bold text-slate-900">{station.name}</h2>
      </div>

      {/* ── Status ─────────────────────────────────────────────────────── */}
      <section className={`bg-white rounded-[20px] p-5 flex flex-col gap-4 border
                          ${isOverdue ? "border-red-200" : "border-slate-200"}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {/* The only looping animation on the screen. */}
            <span className={`w-[7px] h-[7px] rounded-full motion-safe:animate-pulse
                             ${isOverdue ? "bg-red-500" : "bg-sky-500"}`} />
            <span className={`text-[11px] font-bold uppercase tracking-[0.09em]
                             ${isOverdue ? "text-red-600" : "text-sky-700"}`}>
              {isOverdue ? t("session.overtime") : t("session.charging")}
            </span>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            {t("session.started")} <span className="font-data">{clock(startedAt)}</span>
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

        <div className={`h-2 rounded-full overflow-hidden ${isOverdue ? "bg-red-100" : "bg-slate-100"}`}>
          <div
            className={`h-full rounded-full transition-[width] duration-200
                        ${isOverdue ? "bg-red-600" : "bg-sky-500"}`}
            style={{ width: `${isOverdue ? 100 : pct}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-500">
            {t("session.ends")} <span className="font-data font-bold text-slate-900">{clock(endsAt)}</span>
          </span>
          {waiters.length > 0 && (
            <span className="font-semibold text-amber-700">
              {t("session.waitingAfter", { n: waiters.length })}
            </span>
          )}
        </div>

        {/* Make the escalation ladder legible before it fires. */}
        {isOverdue && (
          <p className="text-xs font-medium text-slate-500 border-t border-slate-100 pt-3">
            {overMin < 20
              ? t("session.escalationPending")
              : t("session.escalationSent")}
          </p>
        )}
      </section>

      {/* ── Extend ─────────────────────────────────────────────────────── */}
      <section className="bg-white rounded-[20px] p-5 flex flex-col gap-3 border border-slate-200">
        <span className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-400">
          {t("session.needLonger")}
        </span>
        <div className="grid grid-cols-3 gap-2">
          {PRESETS.map((m) => {
            const off = extendConflict(m);
            return (
              <button
                key={m}
                disabled={off}
                onClick={() => handleExtendSession(m)}
                className={`h-11 rounded-xl text-sm font-bold border transition-colors
                            active:translate-y-px ${
                  off
                    ? "border-slate-200 text-slate-400 cursor-not-allowed bg-white"
                    : "bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100"
                }`}
              >
                {m === 60 ? t("card.extend60") : `+${m} min`}
              </button>
            );
          })}
        </div>
        {blocked.length > 0 && nextBooking && (
          <p className="text-xs font-medium text-slate-500">
            {t("session.extendConflict", {
              preset: blocked[0] === 60 ? t("card.extend60") : `+${blocked[0]} min`,
              name: nextBooking.user,
              time: clock(nextBooking.start),
            })}
          </p>
        )}
      </section>

      {/* ── Car ────────────────────────────────────────────────────────── */}
      {(brand || station.userCar) && (
        <section className="bg-white rounded-[20px] p-4 flex items-center gap-3 border border-slate-200">
          <div
            className="w-[38px] h-[38px] rounded-full grid place-items-center flex-shrink-0"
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
          </div>
        </section>
      )}

      {/* ── Release ────────────────────────────────────────────────────── */}
      {/* Wording describes the physical act, not the database write. */}
      <button
        onClick={release}
        disabled={busy}
        className="h-[52px] rounded-[14px] bg-red-50 border border-red-200 text-red-600
                   text-[15px] font-bold hover:bg-red-100 disabled:opacity-60
                   transition-colors active:translate-y-px"
      >
        {busy ? t("overdue.releasing") : t("session.release")}
      </button>
    </div>
  );
};

export default MySession;
