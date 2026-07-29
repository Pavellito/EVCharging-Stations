import React from "react";
import { useI18n } from "../i18n";
import { myEtaMs, queueAhead } from "../utils/queue";

const MIN = 60_000;

const hhmm = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

/** English needs the ordinal; Hebrew reads better with the bare number. */
export const ordinal = (n, lang) => {
  if (lang === "he") return String(n);
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] || "th"}`;
};

/** One node of the rail: avatar over a caption. */
const Node = ({ label, emoji, color, caption, me }) => (
  <div className="w-[62px] flex-shrink-0 flex flex-col items-center gap-1.5">
    <span
      className={`rounded-full grid place-items-center text-white font-bold
                  ${me ? "w-[34px] h-[34px] text-[11px] ring-4 ring-sky-100" : "w-[30px] h-[30px] text-[11px]"}`}
      style={{ background: me ? "#0284C7" : color || "#CBD5E1" }}
    >
      {emoji || label}
    </span>
    <span className={`text-[10px] text-center truncate w-full
                      ${me ? "font-bold text-sky-600" : "font-semibold text-slate-500"}`}>
      {caption}
    </span>
  </div>
);

const Connector = () => <span className="flex-1 h-0.5 bg-slate-200 mb-[15px]" />;

/**
 * Queue card — direction 1a's hero.
 *
 * Your position is the page. The rail spells out the order rather than leaving
 * "2nd in line" to be taken on trust: who is plugged in now, who is between you
 * and the cable, and where you sit.
 */
export const QueueCard = ({ station, myPlace, user, avgSessionMin, now, onNudge, onLeave, busy, nudged }) => {
  const { t, lang } = useI18n();

  const ahead = (station.waitingList || []).slice(0, myPlace.index);
  const etaMs = myEtaMs(station, user?.name, avgSessionMin, now);
  const waitMin = etaMs ? Math.max(0, Math.round((etaMs - now) / MIN)) : 0;

  // Charger + everyone between me and it + me. Beyond four nodes the rail stops
  // being readable, so the middle collapses into a count.
  const nodes = [];
  if (station.status === "Occupied" && station.user) {
    nodes.push({
      key: "charging",
      label: station.user.charAt(0).toUpperCase(),
      emoji: station.userAvatarEmoji,
      color: station.userAvatarColor || "#F59E0B",
      caption: t("home.charging"),
    });
  }
  const aheadNodes = ahead.map((e, i) => ({
    key: `a${i}`,
    label: (e.name || "?").charAt(0).toUpperCase(),
    emoji: e.avatarEmoji,
    color: e.avatarColor,
    caption: e.name,
  }));
  if (aheadNodes.length > 2) {
    nodes.push(aheadNodes[0], {
      key: "rest",
      label: `+${aheadNodes.length - 1}`,
      caption: t("home.aheadMany", { n: aheadNodes.length - 1 }),
    });
  } else {
    nodes.push(...aheadNodes);
  }
  nodes.push({
    key: "me",
    me: true,
    label: t("home.you"),
    caption: ahead.length === 0 ? t("home.youreNext") : t("home.nextBut", { n: ahead.length }),
  });

  return (
    <section className="flex-shrink-0 bg-white border border-slate-200 rounded-[20px] p-4
                        flex flex-col gap-3.5">
      <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-400">
        {t("home.placeInLine")}
      </p>

      <div className="flex items-end gap-3">
        <span className="font-data text-[54px] leading-[0.85] font-bold text-sky-600 tracking-[-0.04em]">
          {ordinal(myPlace.index + 1, lang)}
        </span>
        <div className="min-w-0 pb-0.5">
          <p className="text-[15px] font-bold text-slate-900 truncate">{station.name}</p>
          {/* Only when the station document actually carries a location — the
              prototype's "Level −1, bay 14" is not a field we have. */}
          {station.location && (
            <p className="text-xs font-medium text-slate-500 truncate">{station.location}</p>
          )}
        </div>
      </div>

      <div className="flex items-center">
        {/* key is destructured out rather than spread: React rejects a props
            object that carries one, even set to undefined. */}
        {nodes.map(({ key, ...node }, i) => (
          <React.Fragment key={key}>
            {i > 0 && <Connector />}
            <Node {...node} />
          </React.Fragment>
        ))}
      </div>

      <div className="border-t border-[#EEF2F6] pt-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.07em] text-slate-400">
            {t("home.expectTurn")}
          </p>
          <p className="font-data text-[22px] font-bold text-slate-900 mt-0.5">{hhmm(etaMs)}</p>
        </div>
        <span className="font-data text-[13px] font-bold text-sky-700 bg-sky-50 border border-sky-200
                         rounded-full px-2.5 py-1.5 flex-shrink-0">
          {t("home.waitPill", { n: waitMin })}
        </span>
      </div>

      <div className="flex gap-2">
        <button
          onClick={onNudge}
          disabled={busy || nudged || queueAhead(station, user?.name) === 0 && station.status !== "Occupied"}
          className="flex-1 h-[46px] rounded-xl bg-emerald-50 border border-emerald-200
                     text-sm font-bold text-emerald-700 hover:bg-emerald-100
                     disabled:opacity-50 disabled:cursor-not-allowed
                     transition-colors active:translate-y-px"
        >
          {nudged ? t("home.fiveAwaySent") : t("home.fiveAway")}
        </button>
        <button
          onClick={onLeave}
          disabled={busy}
          className="w-[106px] h-[46px] rounded-xl bg-white border border-slate-200 text-sm
                     font-bold text-slate-600 hover:border-slate-300 disabled:opacity-50
                     transition-colors active:translate-y-px"
        >
          {t("home.leaveLine")}
        </button>
      </div>
    </section>
  );
};

export default QueueCard;
