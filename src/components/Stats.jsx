import React, { useEffect, useState } from "react";
import { collection, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { ChevronLeft } from "lucide-react";
import { db } from "../firebase";
import { isDemoMode, demoSessions } from "../devFixtures";
import { useI18n } from "../i18n";

const DAY = 24 * 60 * 60 * 1000;
const WINDOW_DAYS = 30;

/** The office day. Ten bars, matching the handoff. */
const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

/** 1st, 2nd, 3rd, 4th. Ranks stop at HOURS.length (10), so 11th-13th never come up. */
const ordinal = (n) => `${n}${["th", "st", "nd", "rd"][n] || "th"}`;

const hm = (min) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, "0")}`;

const Tile = ({ label, value, good }) => (
  <div className={`bg-white rounded-2xl p-4 flex flex-col gap-1.5 border
                   ${good ? "border-emerald-200" : "border-slate-200"}`}>
    <p className={`text-[11px] font-bold uppercase tracking-[0.08em]
                   ${good ? "text-emerald-600" : "text-slate-400"}`}>
      {label}
    </p>
    <p className={`font-data text-[26px] font-bold ${good ? "text-emerald-700" : "text-slate-900"}`}>
      {value}
    </p>
  </div>
);

/**
 * Stats — framed around courtesy rather than personal totals.
 *
 * "Hours plugged" is a vanity number; whether you hand the cable back when you
 * said you would is the one that affects everyone else, so it gets the emerald
 * tile and the closing line.
 *
 * The courtesy figures need `plannedMinutes` on the session record, which was
 * only added in this step. Sessions written before it carry null and are
 * excluded rather than counted as on-time — a metric that flatters everyone
 * retroactively is worse than one that admits it has no data yet.
 */
export const Stats = ({ user, onBack }) => {
  const { t, lang } = useI18n();
  const [mine, setMine] = useState(null);
  const [all, setAll] = useState(null);

  useEffect(() => {
    if (isDemoMode()) {
      const { mine: m, all: a } = demoSessions(user?.name);
      setMine(m); setAll(a);
      return;
    }
    let live = true;
    const since = Date.now() - WINDOW_DAYS * DAY;
    (async () => {
      try {
        const [mySnap, allSnap] = await Promise.all([
          getDocs(query(
            collection(db, "sessions"),
            where("userName", "==", user?.name || ""),
            where("startedAt", ">=", since),
            orderBy("startedAt", "desc"), limit(300)
          )),
          getDocs(query(
            collection(db, "sessions"),
            where("startedAt", ">=", since),
            orderBy("startedAt", "desc"), limit(1000)
          )),
        ]);
        if (!live) return;
        setMine(mySnap.docs.map((d) => d.data()));
        setAll(allSnap.docs.map((d) => d.data()));
      } catch {
        if (live) { setMine([]); setAll([]); }
      }
    })();
    return () => { live = false; };
  }, [user?.name]);

  const loading = mine === null || all === null;

  // ── Derived ──────────────────────────────────────────────────────────────
  const sessions = mine || [];
  const totalMin = sessions.reduce((s, r) => s + (r.durationMinutes || 0), 0);
  const avgMin   = sessions.length ? totalMin / sessions.length : 0;

  // Only sessions that recorded what was booked can answer the courtesy
  // questions. Kept separate from `sessions` so the counts above stay honest.
  const scored     = sessions.filter((s) => typeof s.overrunMinutes === "number");
  const onTime     = scored.filter((s) => s.overrunMinutes <= 0).length;
  const onTimePct  = scored.length ? Math.round((onTime / scored.length) * 100) : null;
  const myOverrun  = scored.length
    ? scored.reduce((s, r) => s + r.overrunMinutes, 0) / scored.length
    : null;

  const teamScored = (all || []).filter((s) => typeof s.overrunMinutes === "number");
  const teamOverrun = teamScored.length
    ? teamScored.reduce((s, r) => s + r.overrunMinutes, 0) / teamScored.length
    : null;

  // Rank by average overrun, best first. Only meaningful with a few people in.
  let myRank = null;
  if (teamScored.length) {
    const byUser = {};
    for (const s of teamScored) {
      (byUser[s.userName] ||= []).push(s.overrunMinutes);
    }
    const ranked = Object.entries(byUser)
      .filter(([, v]) => v.length >= 3)
      .map(([name, v]) => ({ name, avg: v.reduce((a, b) => a + b, 0) / v.length }))
      .sort((a, b) => a.avg - b.avg);
    const i = ranked.findIndex((r) => r.name === user?.name);
    if (i !== -1 && ranked.length >= 3) myRank = i + 1;
  }

  // Busiest hours, everyone's sessions, by the hour they plugged in.
  const byHour = HOURS.map((h) => ({
    h, n: (all || []).filter((s) => s.startedAt && new Date(s.startedAt).getHours() === h).length,
  }));
  const peak = Math.max(1, ...byHour.map((b) => b.n));
  const busiestSorted = [...byHour].sort((a, b) => b.n - a.n);

  const myHours = {};
  for (const s of sessions) {
    if (!s.startedAt) continue;
    const h = new Date(s.startedAt).getHours();
    myHours[h] = (myHours[h] || 0) + 1;
  }
  const myUsualHour = Object.entries(myHours).sort((a, b) => b[1] - a[1])[0]?.[0];
  const myHourRank = myUsualHour != null
    ? busiestSorted.findIndex((b) => b.h === Number(myUsualHour)) + 1
    : 0;
  const quietest = busiestSorted[busiestSorted.length - 1];
  const takeaway = {
    hour:  `${String(myUsualHour).padStart(2, "0")}:00`,
    rank:  lang === "he" ? myHourRank : ordinal(myHourRank),
    quiet: `${String(quietest.h).padStart(2, "0")}:00`,
  };

  const barClass = (n) =>
    n === 0 ? "bg-slate-100"
      : n >= peak * 0.75 ? "bg-sky-500"
        : n >= peak * 0.4 ? "bg-sky-200" : "bg-slate-200";

  return (
    <div className="flex flex-col gap-3 max-w-2xl">
      <div className="flex items-center gap-2.5">
        <button
          onClick={onBack}
          aria-label={t("stats.back")}
          className="p-1 -ms-1 rounded-full hover:bg-slate-100 transition-colors"
        >
          <ChevronLeft className="w-5 h-5 text-slate-900 rtl:rotate-180" strokeWidth={2} />
        </button>
        <h2 className="text-2xl font-extrabold tracking-[-0.03em] text-slate-900 flex-1">
          {t("stats.title")}
        </h2>
        <span className="text-xs font-bold text-slate-500 bg-white border border-slate-200
                         rounded-full px-3 py-1.5">
          {t("stats.window", { n: WINDOW_DAYS })}
        </span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-24 text-slate-500">
          <span className="w-6 h-6 border-4 border-sky-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : sessions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center">
          <p className="text-sm font-bold text-slate-900">{t("stats.emptyTitle")}</p>
          <p className="text-xs font-medium text-slate-500 mt-1">{t("stats.emptyBody")}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <Tile label={t("stats.sessions")} value={sessions.length} />
            <Tile label={t("stats.hours")} value={(totalMin / 60).toFixed(1)} />
            <Tile
              label={t("stats.onTime")}
              value={onTimePct === null ? "—" : `${onTimePct}%`}
              good={onTimePct !== null}
            />
            <Tile label={t("stats.avgSession")} value={hm(avgMin)} />
          </div>

          {onTimePct === null && (
            <p className="text-xs font-medium text-slate-500 px-1">{t("stats.noPlanned")}</p>
          )}

          <section className="bg-white border border-slate-200 rounded-[18px] p-4 flex flex-col gap-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-400">
                {t("stats.busiest")}
              </p>
              <p className="text-[11px] font-semibold text-slate-500">
                {t("stats.window", { n: WINDOW_DAYS })}
              </p>
            </div>

            <div className="flex items-end gap-1.5 h-[108px]">
              {byHour.map(({ h, n }) => (
                <div key={h} className="flex-1 flex flex-col items-center gap-1.5 justify-end h-full">
                  <span
                    title={t("stats.barTitle", { n, h: String(h).padStart(2, "0") })}
                    className={`w-full rounded-[5px] ${barClass(n)}`}
                    style={{ height: `${Math.max(4, (n / peak) * 86)}px` }}
                  />
                  <span className="font-data text-[9px] font-bold text-slate-400">{h}</span>
                </div>
              ))}
            </div>

            <p className="text-xs font-medium text-slate-500 leading-relaxed">
              {myUsualHour != null && myHourRank > 0
                ? (myHourRank === 1 ? t("stats.takeawayTop", takeaway) : t("stats.takeaway", takeaway))
                : t("stats.takeawayNone")}
            </p>
          </section>

          {myOverrun !== null && (
            <section className="bg-white border border-slate-200 rounded-[18px] p-4
                                flex items-center gap-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900">
                  {myOverrun <= 0
                    ? t("stats.courtesyEarly", { n: Math.abs(Math.round(myOverrun)) })
                    : t("stats.courtesyLate", { n: Math.round(myOverrun) })}
                </p>
                {teamOverrun !== null && (
                  <p className="text-xs font-medium text-slate-500 mt-0.5">
                    {teamOverrun <= 0
                      ? t("stats.teamEarly", { n: Math.abs(Math.round(teamOverrun)) })
                      : t("stats.teamLate", { n: Math.round(teamOverrun) })}
                  </p>
                )}
              </div>
              {myRank && (
                <span className="font-data text-[13px] font-bold text-emerald-700 bg-emerald-50
                                 border border-emerald-200 rounded-full px-2.5 py-1.5 flex-shrink-0">
                  {t("stats.rank", { n: myRank })}
                </span>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
};

export default Stats;
