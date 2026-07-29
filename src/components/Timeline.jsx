import React from "react";
import { useI18n } from "../i18n";
import { hourMarks, timelineSegments, windowFor } from "../utils/timeline";

const hhmm = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

/** One accent per state, per the handoff's colour table. */
const SEGMENT_CLASS = {
  "in-use": "bg-sky-500",
  overdue:  "bg-red-500",
  queue:    "bg-slate-300",
  you:      "bg-sky-600 ring-[3px] ring-[#E0F2FE]",
  booked:   "bg-indigo-500",
};

/** 45° hatch for out of service — slate-200 on slate-100, held back to 55%. */
const HATCH = {
  backgroundImage:
    "repeating-linear-gradient(45deg, #E2E8F0 0 4px, #F1F5F9 4px 8px)",
  opacity: 0.55,
};

const Swatch = ({ className, label }) => (
  <span className="flex items-center gap-1">
    <span className={`w-2 h-2 rounded-sm ${className}`} />
    <span className="text-[10px] font-semibold text-slate-500">{label}</span>
  </span>
);

/**
 * Six chargers as lanes over the next four hours, the user's own slot marked.
 *
 * Direction 1b. The grid of six cards could say what each charger is doing but
 * never when it would be free, so "should I wait here or walk to another one"
 * needed six cards read in sequence and a subtraction. Lanes answer it by
 * shape.
 *
 * Segment offsets use inset-inline-start rather than left, so the lanes reverse
 * under dir="rtl" instead of drawing right-to-left time left-to-right.
 */
export const Timeline = ({ stations, userName, avgSessionMin = 60, now = Date.now() }) => {
  const { t } = useI18n();
  const { start, end } = windowFor(now);

  return (
    <section className="flex-shrink-0 bg-white border border-slate-200 rounded-[20px] p-4 px-3.5
                        flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-400">
          {t("home.next4h")}
        </p>
        <div className="flex items-center gap-2.5">
          <Swatch className="bg-sky-500"     label={t("home.legendInUse")} />
          <Swatch className="bg-indigo-500"  label={t("home.legendBooked")} />
          <Swatch className="bg-emerald-500" label={t("home.legendFree")} />
        </div>
      </div>

      {/* Axis. ps-[84px] clears the 76px lane label plus its 8px gap. */}
      <div className="flex ps-[84px]">
        {hourMarks(start).map((ms) => (
          <span key={ms} className="flex-1 font-data text-[10px] font-bold text-slate-400">
            {hhmm(ms)}
          </span>
        ))}
      </div>

      <div className="flex flex-col gap-[7px]">
        {stations.map((station) => {
          const segments = timelineSegments(station, {
            userName, avgSessionMin, now, windowStart: start, windowEnd: end,
          });
          return (
            <div key={station.id} className="flex items-center gap-2">
              <span className="w-[76px] flex-shrink-0 text-[11px] font-bold text-slate-600 truncate">
                {station.name}
              </span>
              {/* No overflow-hidden: the YOU segment bleeds 3px past the lane
                  and its ring would be clipped away. Segment percentages are
                  already clamped to the window, so nothing else escapes. */}
              <div className="relative flex-1 h-[22px] rounded-md bg-emerald-50">
                {segments.map((s, i) =>
                  s.type === "oos" ? (
                    <span key={i} className="absolute inset-0 rounded-md" style={HATCH} />
                  ) : (
                    <span
                      key={i}
                      title={s.name || undefined}
                      className={`absolute flex items-center justify-center rounded-[3px]
                                  ${SEGMENT_CLASS[s.type]} ${s.type === "you" ? "z-10" : ""}`}
                      style={{
                        insetInlineStart: `${s.startPct}%`,
                        width: `${s.widthPct}%`,
                        // Your own slot breaks the lane's bounds by 3px so the
                        // ring reads as a highlight rather than a fill.
                        top: s.type === "you" ? -3 : 0,
                        bottom: s.type === "you" ? -3 : 0,
                        transition: "width 200ms, inset-inline-start 200ms",
                      }}
                    >
                      {s.type === "you" && s.widthPct > 8 && (
                        <span className="text-[10px] font-bold text-white leading-none">
                          {t("home.you")}
                        </span>
                      )}
                    </span>
                  )
                )}
              </div>
            </div>
          );
        })}
      </div>

      <p className="border-t border-[#EEF2F6] pt-2 text-[11px] font-semibold text-slate-400">
        {t("home.legendFootnote")}
      </p>
    </section>
  );
};

export default Timeline;
