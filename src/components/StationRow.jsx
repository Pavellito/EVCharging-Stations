import React from "react";
import { useI18n } from "../i18n";
import { remainingMin, sessionEndMs } from "../utils/queue";
import { ordinal } from "./QueueCard";

const MIN = 60_000;

const hhmm = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

/**
 * One charger as a 56px row — direction 1a's list.
 *
 * The state colour is a 3px bar rather than a glow, a gradient and a tint at
 * once, and the sub-line says the one fact that decides whether you walk over:
 * how long until it is free, and who is already in front of you.
 */
export const StationRow = ({ station, user, myPlace, now, onStart, onJoin, busy }) => {
  const { t, lang } = useI18n();

  const list = Array.isArray(station.waitingList) ? station.waitingList : [];
  const isOccupied = station.status === "Occupied";
  const isOos = station.status === "Maintenance";
  const end = sessionEndMs(station);
  const isOverdue = isOccupied && end && now > end;
  const mineHere = myPlace?.stationId === station.id;
  const nextBooking = (station.bookings || [])
    .filter((b) => b?.start > now)
    .sort((a, b) => a.start - b.start)[0];

  const bar =
    isOos ? "bg-slate-300" :
      isOverdue ? "bg-red-500" :
        isOccupied ? "bg-sky-500" :
          nextBooking ? "bg-indigo-500" : "bg-emerald-500";

  let sub;
  if (isOos) {
    sub = <span className="text-slate-500">{t("row.oos")}</span>;
  } else if (isOverdue) {
    sub = (
      <span className="text-red-600 font-semibold">
        {mineHere
          ? t("row.overdueMine", {
              n: Math.round((now - end) / MIN),
              ord: ordinal(myPlace.index + 1, lang),
            })
          : t("row.overdue", { n: Math.round((now - end) / MIN) })}
      </span>
    );
  } else if (isOccupied) {
    sub = (
      <span className="text-slate-500">
        {station.user} ·{" "}
        <span className="font-data font-bold text-sky-700">{remainingMin(station, now)} min</span>
        {" "}{t("row.left")}
      </span>
    );
  } else if (nextBooking) {
    sub = (
      <span className="text-slate-500">
        {t("row.freeBooked")} <span className="font-data font-bold">{hhmm(nextBooking.start)}</span>
      </span>
    );
  } else {
    sub = (
      <span className="text-slate-500">
        {list.length ? t("row.freeWaiting", { n: list.length }) : t("row.freeNobody")}
      </span>
    );
  }

  return (
    <div className={`flex items-center gap-3 px-3.5 py-3.5 border-t border-[#EEF2F6] first:border-t-0
                     ${isOverdue ? "bg-[#FFFBFB]" : ""}`}>
      <span className={`w-[3px] h-[34px] rounded-sm flex-shrink-0 ${bar}`} />

      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-slate-900 truncate">{station.name}</p>
        <p className="text-xs font-medium mt-0.5 truncate">{sub}</p>
      </div>

      {/* A queue is worth more than a button here: it says why you should not
          bother walking over. Only when nobody is waiting does the row offer an
          action. */}
      {list.length > 0 ? (
        <div className="flex items-center flex-shrink-0">
          {list.slice(0, 4).map((e, i) => (
            <span
              key={i}
              title={e.name}
              className="w-6 h-6 rounded-full grid place-items-center text-[10px] font-bold text-white
                         ring-2 ring-white -ms-2 first:ms-0"
              style={{ background: e.name === user?.name ? "#0284C7" : e.avatarColor || "#CBD5E1" }}
            >
              {e.avatarEmoji || (e.name || "?").charAt(0).toUpperCase()}
            </span>
          ))}
          {list.length > 4 && (
            <span className="text-[10px] font-bold text-slate-500 ms-1.5">+{list.length - 4}</span>
          )}
        </div>
      ) : isOos ? null : station.status === "Free" ? (
        <button
          onClick={() => onStart(station)}
          disabled={busy}
          className="h-[34px] px-3.5 rounded-full bg-emerald-50 border border-emerald-200
                     text-xs font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50
                     transition-colors active:translate-y-px flex-shrink-0"
        >
          {t("home.start")}
        </button>
      ) : (
        <button
          onClick={() => onJoin(station)}
          disabled={busy || mineHere}
          className="h-[34px] px-3.5 rounded-full bg-white border border-slate-200
                     text-xs font-bold text-slate-600 hover:border-slate-300 disabled:opacity-50
                     transition-colors active:translate-y-px flex-shrink-0"
        >
          {t("row.join")}
        </button>
      )}
    </div>
  );
};

export default StationRow;
