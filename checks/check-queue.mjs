/**
 * Checks for the home screen's queue maths.  npm run check:queue
 *
 * The repo has no test runner; these are the assertions that would otherwise
 * only be checkable by reading numbers off a screen. Every function under test
 * is pure and takes `now`, which is the whole reason they live in
 * src/utils/queue.js rather than inside the component.
 */
import {
  remainingMin, queueAhead, freeAtMs, myEtaMs, bestPlace, fasterAlternative, sessionEndMs,
} from "../src/utils/queue.js";

const MIN = 60_000;
// A fixed "now" at 14:23 so every expectation below is a stable clock time.
const now = new Date(2026, 6, 29, 14, 23, 0, 0).getTime();
const at = (h, m = 0) => new Date(2026, 6, 29, h, m, 0, 0).getTime();
const hhmm = (ms) => new Date(ms).toTimeString().slice(0, 5);

let fails = 0;
const eq = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}: got ${JSON.stringify(got)}${ok ? "" : ` want ${JSON.stringify(want)}`}`);
};

// ── charging, 45 min left, me second in a queue of two ──────────────────────
const charging = {
  id: "s1", status: "Occupied", user: "Dudi",
  timestamp: at(13, 8), duration: 120,               // ends 15:08
  waitingList: [{ name: "Yaniv" }, { name: "Pavel" }],
  bookings: [{ user: "Shadi", start: at(17), end: at(18) }],
};
eq("session end", hhmm(sessionEndMs(charging)), "15:08");
eq("remaining min", remainingMin(charging, now), 45);
eq("queue ahead of Pavel", queueAhead(charging, "Pavel"), 1);
eq("queue ahead counts everyone for a stranger", queueAhead(charging, "Nobody"), 2);
eq("my eta", hhmm(myEtaMs(charging, "Pavel", 60, now)), "16:08");   // 15:08 + 1×60
eq("eta is null when not in this queue", myEtaMs(charging, "Nobody", 60, now), null);
eq("free at, both queued", hhmm(freeAtMs(charging, 60, now)), "17:08");

// ── overdue frees from now, not from an end that has already passed ─────────
const overdue = {
  id: "s2", status: "Occupied", user: "Shadi",
  timestamp: at(11, 30), duration: 120,             // ended 13:30, 53 min over
  waitingList: [{ name: "Pavel" }], bookings: [],
};
eq("no negative remaining once over", remainingMin(overdue, now), 0);
// freeAtMs answers "when could a newcomer plug in" so it counts Pavel's own
// session; myEtaMs answers "when is it *my* turn" so it counts only the people
// ahead of him — none. His turn is the moment the cable is free.
eq("overdue frees for a newcomer after Pavel", hhmm(freeAtMs(overdue, 60, now)), "15:23");
eq("but Pavel's own turn is now", hhmm(myEtaMs(overdue, "Pavel", 60, now)), "14:23");

// ── free and out of service ─────────────────────────────────────────────────
eq("free station frees now", hhmm(freeAtMs({ status: "Free", waitingList: [] }, 60, now)), "14:23");
eq("out of service never frees", freeAtMs({ status: "Maintenance" }, 60, now), null);

// ── the offer card's alternative ────────────────────────────────────────────
const stations = [
  charging,
  { id: "alt-quick", status: "Occupied", user: "Emanuel", timestamp: at(13, 30), duration: 60, waitingList: [], bookings: [] }, // frees 14:30
  { id: "alt-queued", status: "Free", waitingList: [{ name: "Someone" }], bookings: [] },  // has a queue → skipped
  { id: "alt-oos", status: "Maintenance" },
];
const myEta = myEtaMs(charging, "Pavel", 60, now);
const alt = fasterAlternative(stations, { myEta, myStationId: "s1", avgSessionMin: 60, now });
eq("picks the earliest queue-free station", [alt.station.id, hhmm(alt.freeAt)], ["alt-quick", "14:30"]);
eq("no alternative when the gain is under 10 min", fasterAlternative(
  [{ id: "near", status: "Occupied", timestamp: at(14), duration: 63, waitingList: [], bookings: [] }],  // frees 15:03
  { myEta: at(15, 10), myStationId: "s1", avgSessionMin: 60, now }), null);
eq("no alternative without an eta of my own", fasterAlternative(stations, {
  myEta: null, myStationId: "s1", avgSessionMin: 60, now }), null);

// ── The ?demo=1 scenario ────────────────────────────────────────────────────
// Mirrors src/devFixtures.js. Duplicated on purpose: devFixtures reads
// import.meta.env, which node cannot evaluate. Keep the two in step.
const demo = [
  { id: "demo-free", name: "Station 1", status: "Free", waitingList: [], bookings: [] },
  { id: "demo-charging", name: "Station 2", status: "Occupied", user: "Dudi",
    timestamp: now - 45 * MIN, duration: 120,                       // ends now+75
    waitingList: [{ name: "Pavel", joinedAt: now - 8 * MIN }],
    bookings: [{ user: "Yaniv", start: now + 100 * MIN, end: now + 160 * MIN }] },
  { id: "demo-overdue", name: "Station 3", status: "Occupied", user: "Shadi",
    timestamp: now - 190 * MIN, duration: 120,                      // 70 min over
    waitingList: [{ name: "Emanuel", notifiedAt: now - 2 * MIN }, { name: "Yaniv" }],
    bookings: [] },
  { id: "demo-queue", name: "Station 4", status: "Occupied", user: "Emanuel",
    timestamp: now - 112 * MIN, duration: 120,                      // 8 min left
    waitingList: [{ name: "Yaniv", joinedAt: now - 5 * MIN }], bookings: [] },
  { id: "demo-booked", name: "Station 5", status: "Free", waitingList: [],
    bookings: [{ user: "Yaniv", start: now + 40 * MIN, end: now + 160 * MIN }] },
  { id: "demo-maintenance", name: "Station 6", status: "Maintenance", waitingList: [], bookings: [] },
];

// Yaniv is queued at two stations. The one that matters is the one that arrives
// first, not the first one in document order.
const yaniv = bestPlace(demo, "Yaniv", 60, now);
eq("picks Yaniv's soonest queue, not the first found", [yaniv.stationId, yaniv.index], ["demo-queue", 0]);
eq("Yaniv is next in that queue", queueAhead(yaniv.station, "Yaniv"), 0);
eq("no faster alternative when he is 8 min out", fasterAlternative(demo, {
  myEta: yaniv.etaMs, myStationId: yaniv.stationId, avgSessionMin: 60, now }), null);

// Pavel is behind a session with 75 min left, so Station 1 (free, unqueued) is
// the offer.
const pavel = bestPlace(demo, "Pavel", 60, now);
eq("Pavel's place", [pavel.stationId, pavel.index, Math.round((pavel.etaMs - now) / MIN)],
   ["demo-charging", 0, 75]);
eq("suggests the free station", fasterAlternative(demo, {
  myEta: pavel.etaMs, myStationId: pavel.stationId, avgSessionMin: 60, now }).station.id, "demo-free");
eq("someone in no queue has no place", bestPlace(demo, "Nobody", 60, now), null);
eq("Emanuel's turn is held for him", bestPlace(demo, "Emanuel", 60, now).isReserved, true);
eq("Yaniv's is not", yaniv.isReserved, false);

console.log(fails ? `\n${fails} check(s) failed` : "\nall queue checks passed");
process.exit(fails ? 1 : 0);
