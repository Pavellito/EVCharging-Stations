import React, { useState } from "react";
import { Clock } from "lucide-react";
import { useStationLogic } from "../hooks/useStationLogic";
import { useI18n } from "../i18n";

const WINDOW_SEC = 300; // must match the auto-expire window in useStationLogic

const mmss = (sec) => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/**
 * Your turn — the 5-minute handoff, as a full screen.
 *
 * Today this is a Confirm Turn button inside the waitlist panel of one card
 * in a grid. It is the only moment in the app where not noticing a control
 * costs you the slot, so per the handoff it takes over the screen.
 *
 * Mounted only while the signed-in user is first in line, notified, and has
 * not confirmed — so it cannot appear over anyone else's session.
 */
export const YourTurn = ({ station, user }) => {
  const { t } = useI18n();
  const { countdown, waitingList, handleConfirmTurn, handleSetEta, handleLeaveWaitingList } =
    useStationLogic(station, user);
  const [busy, setBusy] = useState(false);

  const secs = countdown ?? 0;
  const pct  = Math.max(0, Math.min(100, (secs / WINDOW_SEC) * 100));

  const waiters = Array.isArray(waitingList) ? waitingList : [];
  const behind  = waiters[1];

  const act = (fn) => async () => { setBusy(true); await fn(); setBusy(false); };

  return (
    <div className="fixed inset-0 z-[60] bg-emerald-50 overflow-y-auto">
      <div className="min-h-full flex flex-col items-center justify-center px-5 py-10 gap-[18px] text-center">

        <span className="inline-flex items-center gap-2 bg-white border border-emerald-200
                         rounded-full px-3 py-1.5">
          <span className="w-[7px] h-[7px] rounded-full bg-emerald-500 motion-safe:animate-pulse" />
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-700">
            {t("turn.pill", { station: station.name })}
          </span>
        </span>

        <div className="flex flex-col gap-2 items-center">
          <h1 className="text-[36px] leading-none font-extrabold tracking-[-0.035em] text-[#052E20]">
            {t("turn.title")}
          </h1>
          <p className="text-[15px] font-medium text-emerald-700 max-w-[300px]">
            {behind
              ? t("turn.subWithNext", { name: behind.name })
              : t("turn.sub")}
          </p>
        </div>

        {/* Countdown */}
        <div className="w-full max-w-sm bg-white border border-emerald-200 rounded-3xl p-6
                        flex flex-col gap-4">
          <span className="font-data text-[62px] leading-none font-bold text-emerald-700
                           tracking-[-0.04em]">
            {mmss(secs)}
          </span>
          <div className="h-2 rounded-full bg-emerald-50 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-[width] duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
          {behind && (
            <p className="text-xs font-semibold text-slate-500">
              {t("turn.thenNext", { name: behind.name })}
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="w-full max-w-sm flex flex-col gap-2.5">
          <button
            onClick={act(handleConfirmTurn)}
            disabled={busy}
            className="h-[54px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60
                       text-white text-base font-bold transition-colors active:translate-y-px"
          >
            {t("turn.onMyWay")}
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={act(() => handleSetEta(10))}
              disabled={busy}
              className="h-[46px] rounded-xl border border-emerald-300 text-emerald-700
                         text-sm font-bold hover:bg-emerald-100/60 disabled:opacity-60
                         transition-colors active:translate-y-px"
            >
              {t("turn.needTen")}
            </button>
            <button
              onClick={act(handleLeaveWaitingList)}
              disabled={busy}
              className="h-[46px] rounded-xl border border-slate-300 bg-white text-slate-600
                         text-sm font-bold hover:bg-slate-50 disabled:opacity-60
                         transition-colors active:translate-y-px"
            >
              {t("turn.pass")}
            </button>
          </div>
        </div>

        {/* Where to go */}
        <div className="w-full max-w-sm bg-white border border-emerald-200 rounded-2xl p-3.5
                        flex items-center gap-3 text-start">
          <span className="w-9 h-9 rounded-[10px] bg-emerald-50 text-emerald-600
                           grid place-items-center flex-shrink-0">
            <Clock size={17} strokeWidth={2} />
          </span>
          <p className="text-xs font-medium text-slate-600">
            {station.location
              ? t("turn.whereWithBay", { bay: station.location })
              : t("turn.where", { station: station.name })}
          </p>
        </div>
      </div>
    </div>
  );
};

export default YourTurn;
