import React, { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { useStationLogic } from "../hooks/useStationLogic";
import { useI18n } from "../i18n";

/**
 * Overdue banner — renders above every tab and cannot be dismissed.
 *
 * The overdue state used to be a colour on one card in a grid, so it was
 * invisible unless you happened to be looking at that card. It is the only
 * state in the app where someone else is blocked by your inaction, so per the
 * handoff it becomes persistent chrome instead.
 *
 * Mounted only when the signed-in user actually has an overdue session, so
 * useStationLogic here does not run for anyone else.
 */
export const OverdueBanner = ({ station, user }) => {
  const { t } = useI18n();
  const { handleStatusChange, handleSnoozeOverdue, waitingList } = useStationLogic(station, user);
  const [minsOver, setMinsOver] = useState(0);
  const [busy, setBusy] = useState(false);

  // Tick locally from timestamp + duration. The notification for this lives
  // server-side in netlify/functions/check-sessions.js; this is display only.
  useEffect(() => {
    const compute = () => {
      const endsAt = station.timestamp + station.duration * 60_000;
      setMinsOver(Math.max(0, Math.floor((Date.now() - endsAt) / 60_000)));
    };
    compute();
    const id = setInterval(compute, 30_000);
    return () => clearInterval(id);
  }, [station.timestamp, station.duration]);

  const waiters = Array.isArray(waitingList) ? waitingList : [];
  const next = waiters[0];

  // Who is waiting, and are they on their way? Prefer a concrete ETA over a
  // bare count — "Emanuel, 5 min away" tells you whether to hurry.
  const body = (() => {
    if (!next) return t("overdue.nobodyWaiting");
    const etaLeft = next.etaAt ? Math.round((next.etaAt - Date.now()) / 60_000) : null;
    if (etaLeft !== null && etaLeft > 0) {
      return t("overdue.waitingEta", { name: next.name, mins: etaLeft });
    }
    return waiters.length > 1
      ? t("overdue.waitingMany", { name: next.name, n: waiters.length - 1 })
      : t("overdue.waitingOne", { name: next.name });
  })();

  const release = async () => {
    setBusy(true);
    await handleStatusChange("Free");
    setBusy(false);
  };

  return (
    <div className="relative z-50 bg-red-600 text-white px-4 py-4 sm:px-6">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <AlertCircle size={20} strokeWidth={2.2} className="flex-shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-[17px] font-extrabold leading-tight">
              {t("overdue.title")}{" "}
              <span className="font-data">{minsOver}</span>{" "}
              {t("overdue.titleUnit")}
            </p>
            <p className="text-[13px] font-medium text-red-100 mt-0.5">{body}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={release}
            disabled={busy}
            className="h-[46px] px-4 rounded-xl bg-white text-red-700 text-sm font-bold
                       hover:bg-red-50 disabled:opacity-60 transition-colors
                       active:translate-y-px whitespace-nowrap"
          >
            {busy ? t("overdue.releasing") : t("overdue.unplugged")}
          </button>
          <button
            onClick={() => handleSnoozeOverdue(5)}
            className="h-[46px] px-4 rounded-xl border border-white/45 text-white text-sm
                       font-bold hover:bg-white/10 transition-colors active:translate-y-px
                       whitespace-nowrap"
          >
            {t("overdue.snooze")}
          </button>
        </div>
      </div>
    </div>
  );
};

export default OverdueBanner;
