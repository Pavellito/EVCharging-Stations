/**
 * Queue maths for the home screen.
 *
 * Everything here is pure and takes `now` as an argument, so a projection can be
 * checked without a browser or a Firestore — see checks/check-queue.mjs. No new
 * Firestore shape: this derives entirely from what the station documents already
 * carry — `timestamp`, `duration`, `waitingList` and `bookings`.
 */

const MIN = 60_000;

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
