/**
 * Checks for the 1b timeline projection.  node checks/check-timeline.mjs
 *
 * The repo has no test runner; these are the assertions that would otherwise
 * only be checkable by staring at coloured bars in a browser. Every function
 * under test is pure and takes `now`, which is the whole reason they live in
 * utils/timeline.js rather than inside the component.
 */
import {
  windowFor, hourMarks, remainingMin, queueAhead, freeAtMs, myEtaMs,
  timelineSegments, fasterAlternative, bestPlace,
} from "../src/utils/timeline.js";

const MIN = 60_000, HOUR = 60 * MIN;
// A fixed "now" at 14:23 local, so the window snaps to 14:00–18:00.
const now = new Date(2026, 6, 29, 14, 23, 0, 0).getTime();
const { start, end } = windowFor(now);
const at = (h, m = 0) => new Date(2026, 6, 29, h, m, 0, 0).getTime();
const hhmm = (ms) => new Date(ms).toTimeString().slice(0, 5);

let fails = 0;
const eq = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}: got ${JSON.stringify(got)}${ok ? "" : ` want ${JSON.stringify(want)}`}`);
};
const pct = (s) => ({ type: s.type, start: +s.startPct.toFixed(2), width: +s.widthPct.toFixed(2) });

eq("window snaps to the hour", [hhmm(start), hhmm(end)], ["14:00", "18:00"]);
eq("axis marks", hourMarks(start).map(hhmm), ["14:00", "15:00", "16:00", "17:00"]);

// ── charging, 45 min left, one person queued behind me, a booking at 17:00 ──
const charging = {
  id: "s1", status: "Occupied", user: "Dudi",
  timestamp: at(13, 8), duration: 120,               // ends 15:08
  waitingList: [{ name: "Yaniv" }, { name: "Pavel" }],
  bookings: [{ user: "Shadi", start: at(17), end: at(18) }],
};
eq("remaining min", remainingMin(charging, now), 45);
eq("queue ahead of Pavel", queueAhead(charging, "Pavel"), 1);
eq("my eta", hhmm(myEtaMs(charging, "Pavel", 60, now)), "16:08");   // 15:08 + 1×60
eq("free at (both queued)", hhmm(freeAtMs(charging, 60, now)), "17:08");

const segs = timelineSegments(charging, { userName: "Pavel", avgSessionMin: 60, now });
eq("charging lane", segs.map(pct), [
  { type: "in-use", start: 0,     width: 28.33 },  // 14:00 → 15:08 of 240 min
  { type: "queue",  start: 28.33, width: 25 },     // Yaniv 15:08 → 16:08
  { type: "you",    start: 53.33, width: 25 },     // me    16:08 → 17:08
  { type: "booked", start: 75,    width: 25 },     // 17:00 → 18:00
]);
eq("my slot is the YOU segment", segs.find((s) => s.type === "you").name, "Pavel");

// ── overdue: red from the scheduled end up to now, queue projects from now ──
const overdue = {
  id: "s2", status: "Occupied", user: "Shadi",
  timestamp: at(11, 30), duration: 120,             // ended 13:30, 53 min over
  waitingList: [{ name: "Pavel" }], bookings: [],
};
eq("overdue lane", timelineSegments(overdue, { userName: "Pavel", avgSessionMin: 60, now }).map(pct), [
  { type: "overdue", start: 0,     width: 9.58 },   // clipped: only 14:00 → 14:23 is in the window
  { type: "you",     start: 9.58,  width: 25 },     // 14:23 → 15:23
]);
eq("overdue frees from now, not from its end", hhmm(freeAtMs(overdue, 60, now)), "15:23");

// ── free station, nobody queued: an empty lane, all track ──
eq("free lane is empty", timelineSegments({ id: "s3", status: "Free", waitingList: [], bookings: [] }, { now }), []);

// ── out of service hatches the whole lane ──
eq("oos lane", timelineSegments({ id: "s4", status: "Maintenance" }, { now }).map(pct),
   [{ type: "oos", start: 0, width: 100 }]);

// ── clipping: a session that started before the window and a booking past it ──
eq("clipped to the window", timelineSegments({
  id: "s5", status: "Occupied", user: "Dudi", timestamp: at(9), duration: 600,  // 09:00→19:00
  waitingList: [], bookings: [{ user: "X", start: at(17, 30), end: at(21) }],
}, { now }).map(pct), [
  { type: "in-use", start: 0,  width: 100 },
  { type: "booked", start: 87.5, width: 12.5 },     // 17:30 → 18:00, tail dropped
]);

// ── the suggestion card's alternative ──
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
  [{ id: "near", status: "Occupied", timestamp: at(14), duration: 63, waitingList: [], bookings: [] }],  // frees 15:03, eta 16:08... 
  { myEta: at(15, 10), myStationId: "s1", avgSessionMin: 60, now }), null);

// ── The ?demo=1 scenario ──────────────────────────────────────────────────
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

// Yaniv is queued at two stations. The one that matters is the one that
// arrives first, not the first one in document order.
const yaniv = bestPlace(demo, "Yaniv", 60, now);
eq("picks Yaniv's soonest queue, not the first found", [yaniv.stationId, yaniv.index], ["demo-queue", 0]);
eq("Yaniv is next in that queue", queueAhead(yaniv.station, "Yaniv"), 0);
eq("no faster alternative when he is 8 min out", fasterAlternative(demo, {
  myEta: yaniv.etaMs, myStationId: yaniv.stationId, avgSessionMin: 60, now }), null);

// Pavel is behind a session with 75 min left, so Station 1 (free, unqueued) is
// the suggestion card's alternative.
const pavel = bestPlace(demo, "Pavel", 60, now);
eq("Pavel's place", [pavel.stationId, pavel.index, Math.round((pavel.etaMs - now) / MIN)],
   ["demo-charging", 0, 75]);
eq("suggests the free station", fasterAlternative(demo, {
  myEta: pavel.etaMs, myStationId: pavel.stationId, avgSessionMin: 60, now }).station.id, "demo-free");
eq("someone in no queue has no place", bestPlace(demo, "Nobody", 60, now), null);

// Every demo lane produces segments the component can draw.
eq("demo lanes", demo.map((s) =>
  timelineSegments(s, { userName: "Pavel", avgSessionMin: 60, now }).map((x) => x.type).join("+") || "empty"),
  ["empty", "in-use+you+booked", "overdue+queue+queue", "in-use+queue", "booked", "oos"]);

console.log(fails ? `\n${fails} check(s) failed` : "\nall timeline checks passed");
process.exit(fails ? 1 : 0);
