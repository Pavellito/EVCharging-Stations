const admin = require("firebase-admin");

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId:   process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey:  (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
    }),
  });
}

const db = admin.firestore();

const { partitionBookings } = require("./dailyCopy");

const DEDUP_DOC = "cron-state";
function israelToday() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
}
async function alreadyFiredToday(kind) {
  try {
    const snap = await db.collection("config").doc(DEDUP_DOC).get();
    if (!snap.exists) return null;
    const data = snap.data() || {};
    if (data[`${kind}Date`] === israelToday()) {
      return { firedAt: data[`${kind}FiredAt`] || 0, date: data[`${kind}Date`] };
    }
    return null;
  } catch { return null; }
}
async function markFiredToday(kind) {
  try {
    await db.collection("config").doc(DEDUP_DOC).set(
      { [`${kind}Date`]: israelToday(), [`${kind}FiredAt`]: Date.now() },
      { merge: true }
    );
  } catch (e) { console.warn("markFired failed:", e); }
}

/** Write the inbox row a person deserves when the sweep ends something of theirs. */
async function writeInboxItem(userName, type, title, body) {
  if (!userName) return;
  try {
    await db.collection("notifications").doc(userName).collection("items").add({
      type, title, body, createdAt: Date.now(), readAt: null,
    });
  } catch (e) {
    console.warn("inbox write failed:", e.message);
  }
}

/**
 * Record a session the sweep is about to end.
 *
 * Sessions are normally written by the client when someone presses release, so
 * anything the reset closed used to vanish: no row in `sessions`, and therefore
 * no plannedMinutes or overrunMinutes. The people whose sessions the reset has
 * to clean up are exactly the ones who ran over, so "released on time" on the
 * Stats screen was computed from a sample with the worst offenders removed.
 */
async function recordSession(station) {
  const startedAt = Number(station.timestamp);
  const planned   = Number(station.duration) || null;
  if (!startedAt || !station.user) return;
  const durationMinutes = Math.max(1, Math.round((Date.now() - startedAt) / 60_000));
  try {
    await db.collection("sessions").add({
      userName:        station.user,
      stationId:       station.id,
      stationName:     station.name || station.id,
      startedAt,
      endedAt:         Date.now(),
      durationMinutes,
      plannedMinutes:  planned,
      overrunMinutes:  planned ? durationMinutes - planned : null,
      endedBy:         "daily-reset",
    });
  } catch (e) {
    console.warn("session record failed:", e.message);
  }
}

/**
 * Releases every station to Free and clears waitlists, so each morning starts
 * from a clean slate.
 *
 * Three things it deliberately does *not* do any more:
 *   - It no longer deletes future bookings. `bookings: []` wiped the array
 *     wholesale, and since expire-bookings already prunes anything that ended
 *     over an hour ago, the only bookings left for it to delete were live or
 *     upcoming ones. Booking a charger for tomorrow and losing it at 17:00 the
 *     day before made the feature quietly useless across days.
 *   - It no longer ends a session without recording it (see recordSession).
 *   - It no longer ends one in silence. Having your session closed or your
 *     place in a queue deleted is worth an inbox row, which is the standard
 *     everywhere else in the app.
 *
 * @param {{ force?: boolean }} opts - pass { force: true } to bypass idempotency
 */
async function runReset(opts = {}) {
  // Skip if a reset already fired today (Israel calendar date). A time
  // window blocked legitimate same-time-next-day fires when a test ran
  // late the previous day; date-based check avoids that whole class of bug.
  if (!opts.force) {
    const already = await alreadyFiredToday("reset");
    if (already) {
      console.log(`⏭  reset already fired today (${already.date}) — skipping`);
      return { skipped: true, lastFiredAt: already.firedAt, date: already.date };
    }
  }

  const now      = Date.now();
  const snapshot = await db.collection("stations").get();
  const batch    = db.batch();
  let resetCount = 0;
  let kept       = 0;
  const told     = [];        // [{ userName, type, title, body }]
  const sessions = [];        // stations whose live session needs recording

  snapshot.docs.forEach((docSnap) => {
    const data = { id: docSnap.id, ...docSnap.data() };
    const waitlist = Array.isArray(data.waitingList) ? data.waitingList : [];
    const bookings = Array.isArray(data.bookings) ? data.bookings : [];

    // Future and in-progress bookings survive the sweep; only ones that have
    // finished are dropped, which expire-bookings has usually done already.
    const { keep: futureBookings } = partitionBookings(bookings, now);
    kept += futureBookings.length;

    const wasLive = data.status === "Occupied" && data.timestamp;
    const shouldReset =
      data.status !== "Free" || waitlist.length > 0 || futureBookings.length !== bookings.length;
    if (!shouldReset) return;

    if (wasLive) {
      sessions.push(data);
      const overMin = data.duration
        ? Math.round((now - data.timestamp) / 60_000) - Number(data.duration)
        : 0;
      told.push({
        userName: data.user,
        type: "station-free",
        title: "Your session was closed for the day",
        body: overMin > 0
          ? `${data.name} was released in the evening reset, ${overMin} min past your slot. It is free again for tomorrow.`
          : `${data.name} was released in the evening reset. It is free again for tomorrow.`,
      });
    }

    for (const w of waitlist) {
      if (!w?.name || w.name === data.user) continue;
      told.push({
        userName: w.name,
        type: "booking-expired",
        title: "Queue cleared for the day",
        body: `The queue at ${data.name} was cleared in the evening reset. Join again tomorrow if you still need it.`,
      });
    }

    batch.update(docSnap.ref, {
      status:             "Free",
      user:               "",
      userCar:            "",
      userCarBrand:       "",
      userCarColor:       "",
      userAvatarEmoji:    "",
      userAvatarColor:    "",
      timestamp:          null,
      duration:           null,
      booking:            null,
      bookingStart:       null,
      bookingEnd:         null,
      bookings:           futureBookings,
      waitingList:        [],
      comingSoonNotified: false,
      escalationLevel:    0,
    });
    resetCount++;
    console.log(`🔄 Reset station: ${data.name} (was ${data.status}, waitlist=${waitlist.length}, bookings kept=${futureBookings.length})`);
  });

  if (resetCount > 0) await batch.commit();

  // After the writes land, so a failure here cannot leave a station occupied.
  await Promise.all(sessions.map(recordSession));
  await Promise.all(told.map((n) => writeInboxItem(n.userName, n.type, n.title, n.body)));
  // Skip dedup write when force=true so a manual test doesn't block today's real fire.
  if (!opts.force) await markFiredToday("reset");
  console.log(`✅ daily-reset: released ${resetCount} station(s), recorded ${sessions.length} session(s), kept ${kept} future booking(s), told ${told.length} person(s)`);
  return { reset: resetCount, sessionsRecorded: sessions.length, bookingsKept: kept, notified: told.length };
}

module.exports = { runReset };
