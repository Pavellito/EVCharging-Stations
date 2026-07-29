/**
 * Checks for the two daily jobs.  npm run check:daily
 *
 * Both of these were live bugs, which is why they are asserted rather than read:
 * the reset deleted every future booking once a day, and the digest sent the same
 * sentence to everyone every morning.
 */
import { partitionBookings, digestBody } from "../netlify/functions/lib/dailyCopy.js";

const MIN = 60_000;
const HOUR = 60 * MIN;
// 17:00 Israel time, when the reset fires.
const now = new Date("2026-07-29T14:00:00.000Z").getTime();

let fails = 0;
const eq = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fails++;
  console.log(`${ok ? "ok  " : "FAIL"} ${label}: got ${JSON.stringify(got)}${ok ? "" : ` want ${JSON.stringify(want)}`}`);
};

// ── What survives the evening reset ─────────────────────────────────────────
const bookings = [
  { id: "done",     user: "Dudi",  start: now - 3 * HOUR, end: now - 2 * HOUR },
  { id: "live",     user: "Shadi", start: now - 30 * MIN, end: now + 30 * MIN },
  { id: "tonight",  user: "Yaniv", start: now + 2 * HOUR, end: now + 3 * HOUR },
  { id: "tomorrow", user: "Ortal", start: now + 17 * HOUR, end: now + 19 * HOUR },
];
const split = partitionBookings(bookings, now);
eq("keeps live, tonight and tomorrow", split.keep.map((b) => b.id), ["live", "tonight", "tomorrow"]);
eq("drops only the finished one", split.drop.map((b) => b.id), ["done"]);
eq("a booking ending exactly now is finished", partitionBookings([{ id: "x", end: now }], now).keep, []);
eq("no bookings is not an error", partitionBookings(undefined, now), { keep: [], drop: [] });
eq("junk entries are dropped, not kept", partitionBookings([null, {}, { end: "nope" }], now).keep, []);

// ── What the morning digest says ────────────────────────────────────────────
// 09:30–11:30 Israel time on the same day.
const b1 = { stationName: "Station26", start: new Date("2026-07-29T06:30:00.000Z").getTime(),
                                        end:   new Date("2026-07-29T08:30:00.000Z").getTime() };
const b2 = { stationName: "Dudi Station", start: new Date("2026-07-29T11:00:00.000Z").getTime(),
                                          end:   new Date("2026-07-29T12:00:00.000Z").getTime() };

eq("with no booking, it says so rather than trailing off",
   digestBody({ bookings: [], free: 5, total: 6 }),
   "5 of 6 chargers are free right now. Nothing booked for you today.");

eq("one booking leads, park state follows",
   digestBody({ bookings: [b1], free: 5, total: 6 }),
   "You have Station26 from 09:30 to 11:30. 5 of 6 chargers are free right now.");

eq("two bookings are listed in time order regardless of input order",
   digestBody({ bookings: [b2, b1], free: 4, total: 6 }),
   "You have Station26 from 09:30 to 11:30, Dudi Station from 14:00 to 15:00. 4 of 6 chargers are free right now.");

eq("a full car park does not read as '0 of 6 free'",
   digestBody({ bookings: [], free: 0, total: 6 }),
   "All 6 chargers are busy right now. Nothing booked for you today.");

// Times are rendered in Israel time, not the server's zone — a digest that says
// 06:30 for an 09:30 booking is worse than no digest.
eq("times are Israel time", digestBody({ bookings: [b1], free: 1, total: 1 }).includes("09:30"), true);

console.log(fails ? `\n${fails} check(s) failed` : "\nall daily-job checks passed");
process.exit(fails ? 1 : 0);
