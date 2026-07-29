import React, { useEffect, useState } from "react";
import { doc, updateDoc, writeBatch } from "firebase/firestore";
import { Zap } from "lucide-react";
import { toast } from "sonner";
import { db } from "../firebase";
import { deliver } from "../utils/notify";
import { haptic } from "../utils/haptics";
import { useI18n } from "../i18n";
import { Timeline } from "./Timeline";
import {
  fasterAlternative, freeAtMs, myEtaMs, remainingMin, sessionEndMs,
} from "../utils/timeline";

const MIN = 60_000;

const hhmm = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

/** English needs the ordinal; Hebrew reads better with the bare number. */
const ordinal = (n, lang) => {
  if (lang === "he") return String(n);
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] || "th"}`;
};

/** Suppress a repeat "I'm 5 min away" for this long — one nudge is a courtesy. */
const NUDGE_COOLDOWN_MIN = 10;

/**
 * Home — direction 1b, the day timeline.
 *
 * Answers "when is my turn" in the first 200px and offers a faster charger if
 * one exists. Replaces the six-card grid, which could say what each charger was
 * doing but never when any of them would be free — so the question this screen
 * exists to answer took six cards and a subtraction.
 *
 * MySession and YourTurn take over the Now tab when they apply; this renders
 * for someone queued, or for someone with nothing on.
 */
export const Home = ({ stations, user, avgSessionMin = 60, myPlace, onBook }) => {
  const { t, lang } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  const [dismissedAlt, setDismissedAlt] = useState(null);
  const [busy, setBusy] = useState(false);

  // 20s is enough for a minute-resolution screen and cheap: the segments are
  // pure functions of `now`, so a tick is a re-render and no reads.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(id);
  }, []);

  const userName = user?.name || "";
  const myStation = myPlace?.station || null;
  const myEta = myStation ? myEtaMs(myStation, userName, avgSessionMin, now) : null;

  const alt = myEta
    ? fasterAlternative(stations, {
        myEta, myStationId: myPlace.stationId, avgSessionMin, now,
      })
    : null;
  const showAlt = alt && alt.station.id !== dismissedAlt;

  const freeStations = stations.filter(
    (s) => s.status === "Free" && !(s.waitingList || []).length
  );

  // ── The one-line answer ──────────────────────────────────────────────────
  let eyebrow, headline, headlineValue, sub;

  if (myStation) {
    eyebrow = `${myStation.name} · ${t("home.inLine", { ord: ordinal(myPlace.index + 1, lang) })}`;
    headline = t("home.yourTurnApprox");
    headlineValue = hhmm(myEta);

    const over = myStation.status === "Occupied" && sessionEndMs(myStation) < now;
    const blocker =
      myStation.status !== "Occupied"
        ? t("home.blockerFree")
        : over
          ? t("home.blockerOverdue", {
              name: myStation.user,
              n: Math.round((now - sessionEndMs(myStation)) / MIN),
            })
          : t("home.blockerCharging", {
              name: myStation.user, n: remainingMin(myStation, now),
            });

    const ahead = (myStation.waitingList || []).slice(0, myPlace.index);
    const aheadLine =
      ahead.length === 0 ? t("home.aheadNone")
        : ahead.length === 1 ? t("home.aheadOne", { name: ahead[0].name })
          : t("home.aheadMany", { n: ahead.length });

    sub = `${blocker}. ${aheadLine}`;
  } else {
    eyebrow = t("home.rightNow");
    if (freeStations.length > 0) {
      headline = t("home.freeNow", { n: freeStations.length });
      headlineValue = null;
      sub = t("home.freeAre", { names: freeStations.map((s) => s.name).join(", ") });
    } else {
      // Nothing free: the useful number is when that changes.
      const soonest = stations
        .map((s) => ({ s, at: freeAtMs(s, avgSessionMin, now) }))
        .filter((x) => x.at !== null)
        .sort((a, b) => a.at - b.at)[0];
      headline = soonest ? t("home.nextFreeApprox") : t("home.nothingFree");
      headlineValue = soonest ? hhmm(soonest.at) : null;
      sub = soonest ? t("home.nextFreeAt", { station: soonest.s.name }) : "";
    }
  }

  // ── Actions ──────────────────────────────────────────────────────────────

  /**
   * Tell whoever is holding the charger that you're nearby. Writes readyAt on
   * the waitlist entry *and* DMs the occupant: a button that only set a flag
   * nobody reads would be decoration.
   */
  const nudge = async () => {
    if (!myStation || busy) return;
    haptic.tap();
    setBusy(true);
    try {
      const list = (myStation.waitingList || []).map((e) =>
        e.name === userName ? { ...e, readyAt: Date.now() } : e
      );
      await updateDoc(doc(db, "stations", myStation.id), { waitingList: list });

      if (myStation.status === "Occupied" && myStation.user && myStation.user !== userName) {
        // English on purpose: notification copy goes to someone else, whose
        // language we do not know. Same convention as useStationLogic.
        await deliver({
          userName: myStation.user,
          type: "coming-soon",
          title: "Someone is on their way",
          body: `${userName} is about 5 minutes away for ${myStation.name}.`,
          dmBody: `${userName} is about 5 minutes away for ${myStation.name}. Unplug when you can.`,
          dm: true,
        });
        toast.success(t("home.nudgeSent", { name: myStation.user }));
      } else {
        toast.success(t("home.nudgeNoted"));
      }
    } catch {
      toast.error(t("err.writeFailed"));
    }
    setBusy(false);
  };

  /** Leave my current queue and join the alternative, in one atomic batch. */
  const moveTo = async () => {
    if (!showAlt || !myStation || busy) return;
    haptic.tap();
    setBusy(true);
    try {
      const target = alt.station;
      const targetList = Array.isArray(target.waitingList) ? target.waitingList : [];
      if (targetList.some((e) => e.name === userName)) {
        toast.error(t("err.alreadyQueued"));
      } else {
        const mine = (myStation.waitingList || []).find((e) => e.name === userName);
        const batch = writeBatch(db);
        batch.update(doc(db, "stations", myStation.id), {
          waitingList: (myStation.waitingList || []).filter((e) => e.name !== userName),
        });
        batch.update(doc(db, "stations", target.id), {
          waitingList: [...targetList, { ...mine, joinedAt: Date.now(), readyAt: null }],
        });
        await batch.commit();
        toast.success(t("home.movedTo", { station: target.name }));
      }
    } catch {
      toast.error(t("err.writeFailed"));
    }
    setBusy(false);
  };

  const nudgedRecently =
    myPlace?.readyAt && now - myPlace.readyAt < NUDGE_COOLDOWN_MIN * MIN;

  return (
    <div className="flex flex-col gap-3">
      {/* Top block — the answer, before any chrome. */}
      <div className="px-1 pt-2 pb-1 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-400 truncate">
            {eyebrow}
          </p>
          {myStation && (
            <span
              className="w-7 h-7 rounded-full grid place-items-center text-white text-xs font-bold flex-shrink-0"
              style={{ background: myStation.userAvatarColor || "#0284C7" }}
            >
              {myStation.userAvatarEmoji || (myStation.user || "?").charAt(0).toUpperCase()}
            </span>
          )}
        </div>
        <h2 className="text-[27px] font-extrabold tracking-[-0.03em] text-slate-900 leading-tight">
          {headline}
          {headlineValue && <span className="font-data text-sky-600"> {headlineValue}</span>}
        </h2>
        {sub && <p className="text-[13px] font-medium text-slate-500 leading-normal">{sub}</p>}
      </div>

      <Timeline
        stations={stations}
        userName={userName}
        avgSessionMin={avgSessionMin}
        now={now}
      />

      {showAlt && (
        <section className="flex-shrink-0 bg-white border border-emerald-200 rounded-[18px] p-4
                            flex flex-col gap-3">
          <div className="flex items-start gap-3">
            <span className="w-[34px] h-[34px] rounded-[10px] bg-emerald-50 grid place-items-center flex-shrink-0">
              <Zap className="w-[18px] h-[18px] text-emerald-600" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">
                {t("home.altFrees", { station: alt.station.name })}{" "}
                <span className="font-data">{hhmm(alt.freeAt)}</span>
              </p>
              <p className="text-xs font-medium text-slate-500 mt-0.5">
                {t("home.altBody", { n: Math.round((myEta - alt.freeAt) / MIN) })}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={moveTo}
              disabled={busy}
              className="flex-1 h-[46px] rounded-xl bg-emerald-600 text-white text-sm font-bold
                         hover:bg-emerald-500 disabled:opacity-60 transition-colors active:translate-y-px"
            >
              {t("home.altMove")}
            </button>
            <button
              onClick={() => setDismissedAlt(alt.station.id)}
              className="w-[92px] h-[46px] rounded-xl bg-white border border-slate-200 text-sm
                         font-bold text-slate-600 hover:border-slate-300 transition-colors active:translate-y-px"
            >
              {t("home.altDismiss")}
            </button>
          </div>
        </section>
      )}

      <div className="flex gap-2 flex-shrink-0">
        {myStation && (
          <button
            onClick={nudge}
            disabled={busy || nudgedRecently}
            className="flex-1 h-[46px] rounded-xl bg-emerald-50 border border-emerald-200
                       text-sm font-bold text-emerald-700 hover:bg-emerald-100
                       disabled:opacity-50 disabled:cursor-not-allowed
                       transition-colors active:translate-y-px"
          >
            {nudgedRecently ? t("home.fiveAwaySent") : t("home.fiveAway")}
          </button>
        )}
        <button
          onClick={onBook}
          className="flex-1 h-[46px] rounded-xl bg-white border border-slate-200 text-sm
                     font-bold text-slate-700 hover:border-slate-300 transition-colors active:translate-y-px"
        >
          {t("home.book")}
        </button>
      </div>
    </div>
  );
};

export default Home;
