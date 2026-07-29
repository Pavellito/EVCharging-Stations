import React, { useEffect, useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { toast } from "sonner";
import { db } from "../firebase";
import { deliver } from "../utils/notify";
import { haptic } from "../utils/haptics";
import { useI18n } from "../i18n";
import { QueueCard } from "./QueueCard";
import { StationRow } from "./StationRow";
import { fasterAlternative, freeAtMs, myEtaMs, sessionEndMs } from "../utils/queue";

const MIN = 60_000;
/**
 * How many charger rows Home shows. Three while the queue card is up, because the
 * card is the answer and the list is context. With no queue card there is a
 * screen and a half of empty space below three rows, so show the lot — every row
 * hidden behind "3 more" is a reason to go and ask in the group instead.
 */
const ROWS_QUEUED = 3;

/** Suppress a repeat "I'm 5 min away" for this long — one nudge is a courtesy. */
const NUDGE_COOLDOWN_MIN = 10;

const hhmm = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

/**
 * Home — direction 1a, the line card.
 *
 * Your own position is the page and the chargers are a list. The grid of six
 * equal cards made every state compete for the same attention, so the one thing
 * the app is opened for — when is it my turn — had to be reassembled by reading
 * four cards.
 *
 * 1a over 1b deliberately: most of the time this car park is entirely free, and
 * a four-hour timeline of six empty lanes says nothing. A list of rows with a
 * Start on each says "go and plug in".
 *
 * MySession and YourTurn take over the Now tab when they apply.
 */
export const Home = ({ stations, user, avgSessionMin = 60, myPlace, onStartAt, onSeeAll }) => {
  const { t } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  const [dismissedAlt, setDismissedAlt] = useState(null);
  const [busy, setBusy] = useState(false);

  // 20s is plenty for a minute-resolution screen, and cheap: every derived
  // value is a pure function of `now`, so a tick costs a render and no reads.
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(id);
  }, []);

  const userName = user?.name || "";
  const myStation = myPlace?.station || null;
  const myEta = myStation ? myEtaMs(myStation, userName, avgSessionMin, now) : null;

  // The free-now offer: somewhere to plug in right away while you stand in a
  // queue somewhere else. This is the failure the redesign is aimed at — waiting
  // on a busy charger while another sits idle.
  const freeNow = stations.find(
    (s) => s.status === "Free" && !(s.waitingList || []).length && s.id !== myPlace?.stationId
  );
  const alt = myEta && !freeNow
    ? fasterAlternative(stations, { myEta, myStationId: myPlace.stationId, avgSessionMin, now })
    : null;
  const offer = myStation && (freeNow || (alt && alt.station.id !== dismissedAlt ? alt.station : null));
  const offerFreeAt = offer ? freeAtMs(offer, avgSessionMin, now) : null;

  const freeCount     = stations.filter((s) => s.status === "Free").length;
  const occupiedCount = stations.filter((s) => s.status === "Occupied").length;

  // Rows worth showing first: whatever the user is queued at, then free, then
  // in use, then out of service. The full list lives on Chargers.
  const rank = (s) => {
    if (s.id === myPlace?.stationId) return 0;
    if (s.status === "Free") return 1;
    if (s.status === "Maintenance") return 3;
    return 2;
  };
  const ordered = [...stations].sort((a, b) => rank(a) - rank(b));
  const shown = myPlace ? ordered.slice(0, ROWS_QUEUED) : ordered;
  const hidden = ordered.length - shown.length;

  // ── Actions ──────────────────────────────────────────────────────────────

  const patchWaitingList = (station, list) =>
    updateDoc(doc(db, "stations", station.id), { waitingList: list });

  /**
   * Tell whoever is holding the charger that you're nearby. Writes readyAt on
   * the waitlist entry *and* messages the occupant: a button that only set a
   * flag nobody reads would be decoration.
   */
  const nudge = async () => {
    if (!myStation || busy) return;
    haptic.tap();
    setBusy(true);
    try {
      await patchWaitingList(myStation, (myStation.waitingList || []).map((e) =>
        e.name === userName ? { ...e, readyAt: Date.now() } : e
      ));

      if (myStation.status === "Occupied" && myStation.user && myStation.user !== userName) {
        // English on purpose: this copy goes to someone else, whose language we
        // do not know. Same convention as useStationLogic.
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

  const leaveLine = async () => {
    if (!myStation || busy) return;
    haptic.tap();
    setBusy(true);
    try {
      await patchWaitingList(myStation, (myStation.waitingList || []).filter((e) => e.name !== userName));
      toast.success(t("home.leftLine", { station: myStation.name }));
    } catch {
      toast.error(t("err.writeFailed"));
    }
    setBusy(false);
  };

  const join = async (station) => {
    if (busy || !userName) return;
    haptic.tap();
    setBusy(true);
    try {
      const list = Array.isArray(station.waitingList) ? station.waitingList : [];
      if (list.some((e) => e.name === userName)) toast.error(t("err.alreadyQueued"));
      else await patchWaitingList(station, [...list, { name: userName, joinedAt: Date.now() }]);
    } catch {
      toast.error(t("err.writeFailed"));
    }
    setBusy(false);
  };

  return (
    <div className="flex flex-col gap-3">
      {myStation ? (
        <QueueCard
          station={myStation}
          myPlace={myPlace}
          user={user}
          avgSessionMin={avgSessionMin}
          now={now}
          onNudge={nudge}
          onLeave={leaveLine}
          busy={busy}
          nudged={!!myPlace.readyAt && now - myPlace.readyAt < NUDGE_COOLDOWN_MIN * MIN}
        />
      ) : (
        /* Not in any queue. The list below is the screen; this is just the
           one-line answer above it. */
        <div className="px-1 pt-1 flex flex-col gap-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-400">
            {t("home.rightNow")}
          </p>
          <h2 className="text-[27px] font-extrabold tracking-[-0.03em] text-slate-900 leading-tight">
            {freeCount > 0 ? t("home.freeNow", { n: freeCount }) : t("home.nothingFree")}
          </h2>
          <p className="text-[13px] font-medium text-slate-500">
            {freeCount > 0
              ? t("home.freeAre", {
                  names: stations.filter((s) => s.status === "Free").map((s) => s.name).join(", "),
                })
              : (() => {
                  const soonest = stations
                    .map((s) => ({ s, at: freeAtMs(s, avgSessionMin, now) }))
                    .filter((x) => x.at !== null)
                    .sort((a, b) => a.at - b.at)[0];
                  return soonest
                    ? t("home.soonest", { station: soonest.s.name, time: hhmm(soonest.at) })
                    : "";
                })()}
          </p>
        </div>
      )}

      {offer && (
        <section className="flex-shrink-0 bg-emerald-50 border border-emerald-200 rounded-2xl
                            px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-emerald-800 truncate">
              {offer.status === "Free"
                ? t("home.freeNowTitle", { station: offer.name })
                : t("home.altFrees", { station: offer.name }) + " " + hhmm(offerFreeAt)}
            </p>
            <p className="text-xs font-medium text-emerald-700 mt-0.5">
              {myEta && offerFreeAt < myEta
                ? t("home.offerSooner", { n: Math.round((myEta - offerFreeAt) / MIN) })
                : t("home.offerNoQueue")}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={() => onStartAt(offer)}
              className="h-11 px-4 rounded-xl bg-emerald-600 text-white text-sm font-bold
                         hover:bg-emerald-500 transition-colors active:translate-y-px"
            >
              {t("home.start")}
            </button>
            {offer.status !== "Free" && (
              <button
                onClick={() => setDismissedAlt(offer.id)}
                className="h-11 px-3 rounded-xl bg-white border border-emerald-200 text-xs
                           font-bold text-emerald-700 transition-colors active:translate-y-px"
              >
                {t("home.altDismiss")}
              </button>
            )}
          </div>
        </section>
      )}

      <div className="flex-shrink-0 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3 px-1">
          <p className="text-[11px] font-bold uppercase tracking-[0.09em] text-slate-400">
            {t("home.allChargers")}
          </p>
          <p className="text-xs font-semibold text-slate-500">
            {t("home.counts", { free: freeCount, inUse: occupiedCount })}
            {hidden > 0 && (
              <>
                {" · "}
                <button onClick={onSeeAll} className="font-bold text-sky-600 hover:text-sky-700">
                  {t("home.more", { n: hidden })}
                </button>
              </>
            )}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {shown.map((s) => (
            <StationRow
              key={s.id}
              station={s}
              user={user}
              myPlace={myPlace}
              now={now}
              onStart={onStartAt}
              onJoin={join}
              busy={busy}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export default Home;
