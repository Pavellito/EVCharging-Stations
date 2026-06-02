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

/**
 * Releases every station to Free and clears waitlists / bookings.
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

  const snapshot = await db.collection("stations").get();
  const batch    = db.batch();
  let resetCount = 0;

  snapshot.docs.forEach((docSnap) => {
    const data = docSnap.data();
    const hasWaitlist      = Array.isArray(data.waitingList) && data.waitingList.length > 0;
    const hasStaleBookings = Array.isArray(data.bookings) && data.bookings.length > 0;
    const shouldReset = data.status !== "Free" || hasWaitlist || hasStaleBookings;
    if (!shouldReset) return;

    batch.update(docSnap.ref, {
      status:             "Free",
      user:               "",
      userCar:            "",
      userCarBrand:       "",
      userAvatarEmoji:    "",
      userAvatarColor:    "",
      timestamp:          null,
      duration:           null,
      booking:            null,
      bookingStart:       null,
      bookingEnd:         null,
      bookings:           [],
      waitingList:        [],
      comingSoonNotified: false,
      escalationLevel:    0,
    });
    resetCount++;
    console.log(`🔄 Reset station: ${data.name} (was ${data.status}, waitlist=${data.waitingList?.length || 0})`);
  });

  if (resetCount > 0) await batch.commit();
  // Skip dedup write when force=true so a manual test doesn't block today's real fire.
  if (!opts.force) await markFiredToday("reset");
  console.log(`✅ daily-reset: released ${resetCount} station(s) to Free`);
  return { reset: resetCount };
}

module.exports = { runReset };
