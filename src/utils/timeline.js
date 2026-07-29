/**
 * Timeline maths for the 1b home screen.
 *
 * Everything here is pure and takes `now` as an argument, so the projection can
 * be checked without a browser or a Firestore. No new Firestore shape: this
 * derives entirely from what the station documents already carry — `timestamp`,
 * `duration`, `waitingList` and `bookings`.
 */

const MIN  = 60_000;
const HOUR = 60 * MIN;

export const WINDOW_HOURS = 4;

/**
 * The visible window: the current hour, plus the next three. Snapping to the
 * hour is what lets the axis print whole hours (14:00 15:00 16:00 17:00)
 * instead of "14:23" and three offsets from it.
 */
export const windowFor = (now = Date.now()) => {
  const d = new Date(now);
  d.setMinutes(0, 0, 0);
  const start = d.getTime();
  return { start, end: start + WINDOW_HOURS * HOUR };
};

/** The hour marks along the axis, as timestamps. One per WINDOW_HOURS. */
export const hourMarks = (windowStart) =>
  Array.from({ length: WINDOW_HOURS }, (_, i) => windowStart + i * HOUR);

export const sessionEndMs = (station) =>
  station?.timestamp && station?.duration
    ? station.timestamp + station.duration * MIN
    : null;

/** Minutes left on the live session. 0 when free, or when already over. */
export const remainingMin = (station, now = Date.now()) => {
  if (station?.status !== "Occupied") return 0;
  const end = sessionEndMs(station);
  if (!end) return 0;
  return Math.max(0, Math.round((end - now) / MIN));
};

/** How many people are queued in front of `userName` — everyone, if absent. */
export const queueAhead = (station, userName) => {
  const list = Array.isArray(station?.waitingList) ? station.waitingList : [];
  const i = list.findIndex((e) => e.name === userName);
  return i === -1 ? list.length : i;
};

/**
 * When the station next comes free, projecting each queued person as one
 * average session. Overdue counts as free-from-now: the projection cannot
 * know how much longer someone will overstay, and pretending otherwise would
 * push every downstream estimate later than it should be.
 */
export const freeAtMs = (station, avgSessionMin, now = Date.now()) => {
  if (station?.status === "Maintenance") return null;
  const list = Array.isArray(station?.waitingList) ? station.waitingList : [];
  const base = station?.status === "Occupied"
    ? Math.max(now, sessionEndMs(station) ?? now)
    : now;
  return base + list.length * avgSessionMin * MIN;
};

/**
 * `myEta` from the handoff: what's left of the current session plus one average
 * session for each person ahead of me. Null when I'm not in this queue.
 */
export const myEtaMs = (station, userName, avgSessionMin, now = Date.now()) => {
  const list = Array.isArray(station?.waitingList) ? station.waitingList : [];
  if (!list.some((e) => e.name === userName)) return null;
  const base = station.status === "Occupied"
    ? Math.max(now, sessionEndMs(station) ?? now)
    : now;
  return base + queueAhead(station, userName) * avgSessionMin * MIN;
};

/**
 * Merge the live session, the queue projection and the bookings into
 * `{ type, startPct, widthPct }` percentages of the window.
 *
 * Types map to one colour each: in-use sky, overdue red, queue slate, you sky
 * with a ring, booked indigo, out-of-service a hatch over the whole lane. Free
 * is not a segment — it is the track showing through.
 */
export const timelineSegments = (station, {
  userName, avgSessionMin = 60, now = Date.now(), windowStart, windowEnd,
} = {}) => {
  const w = windowStart === undefined ? windowFor(now) : { start: windowStart, end: windowEnd };
  const span = w.end - w.start;
  const out = [];

  // Sub-half-percent slivers are under a pixel wide on a 390pt screen. Dropping
  // them is honest; widening them to a visible minimum would not be.
  const push = (type, from, to, extra) => {
    const a = Math.max(from, w.start);
    const b = Math.min(to, w.end);
    if (b <= a) return;
    const widthPct = ((b - a) / span) * 100;
    if (widthPct < 0.5) return;
    out.push({ type, startPct: ((a - w.start) / span) * 100, widthPct, ...extra });
  };

  if (station?.status === "Maintenance") {
    return [{ type: "oos", startPct: 0, widthPct: 100 }];
  }

  const list = Array.isArray(station?.waitingList) ? station.waitingList : [];
  const end  = sessionEndMs(station);
  let cursor = now;

  if (station?.status === "Occupied" && end) {
    // The whole booked session is in use, including the part still to come.
    push("in-use", station.timestamp, end, { name: station.user });
    if (now > end) push("overdue", end, now, { name: station.user });
    cursor = Math.max(now, end);
  }

  // Queue projection. Sequential from the moment the station frees, one average
  // session each. Speculative by nature, which is why the lane's own footnote
  // says grey is the queue rather than a booking.
  for (const entry of list) {
    if (cursor >= w.end) break;
    const slotEnd = cursor + avgSessionMin * MIN;
    const mine = entry.name === userName;
    push(mine ? "you" : "queue", cursor, slotEnd, { name: entry.name });
    cursor = slotEnd;
  }

  // Bookings last, so they paint over a speculative projection rather than
  // under it: a booking is a commitment, the projection is a guess.
  for (const b of Array.isArray(station?.bookings) ? station.bookings : []) {
    if (!b?.start || !b?.end) continue;
    push("booked", b.start, b.end, { name: b.user });
  }

  return out;
};

/**
 * `myPlace` — where the user stands, across every station.
 *
 * A user can be in more than one queue, so this picks the one that arrives
 * first rather than the first station in document order: being 3rd at a station
 * that frees at 15:00 beats being 1st behind a session that runs to 18:00.
 */
export const bestPlace = (stations, userName, avgSessionMin = 60, now = Date.now()) => {
  if (!userName) return null;
  let best = null;

  for (const station of stations || []) {
    const list = Array.isArray(station.waitingList) ? station.waitingList : [];
    const index = list.findIndex((e) => e.name === userName);
    if (index === -1) continue;

    const entry = list[index];
    const first = list[0];
    const place = {
      station,
      stationId: station.id,
      index,
      // Held for them right now — the 5-minute handoff window. YourTurn owns
      // the screen then, so home only needs to know not to compete.
      isReserved: first?.name === userName && !!(first.notifiedAt || first.confirmed),
      confirmed: !!entry.confirmed,
      readyAt: entry.readyAt || null,
      etaMs: myEtaMs(station, userName, avgSessionMin, now),
    };
    if (!best || (place.etaMs ?? Infinity) < (best.etaMs ?? Infinity)) best = place;
  }
  return best;
};

/**
 * The faster alternative behind 1b's suggestion card: a station with nobody
 * queued that frees meaningfully earlier than my own estimate. "Meaningfully"
 * is 10 minutes — below that, moving your place across the car park is not a
 * favour to anyone.
 */
export const MEANINGFUL_GAIN_MIN = 10;

export const fasterAlternative = (stations, { myEta, myStationId, avgSessionMin, now = Date.now() }) => {
  if (!myEta) return null;
  let best = null;
  for (const s of stations || []) {
    if (s.id === myStationId || s.status === "Maintenance") continue;
    if ((Array.isArray(s.waitingList) ? s.waitingList : []).length > 0) continue;
    const at = freeAtMs(s, avgSessionMin, now);
    if (at === null || at > myEta - MEANINGFUL_GAIN_MIN * MIN) continue;
    if (!best || at < best.freeAt) best = { station: s, freeAt: at };
  }
  return best;
};
