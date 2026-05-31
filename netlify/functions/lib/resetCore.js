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
async function alreadyFired(kind, windowMs) {
  try {
    const snap = await db.collection("config").doc(DEDUP_DOC).get();
    if (!snap.exists) return null;
    const lastAt = snap.data()?.[`${kind}FiredAt`] || 0;
    if (Date.now() - lastAt < windowMs) return { firedAt: lastAt };
    return null;
  } catch { return null; }
}
async function markFired(kind) {
  try {
    await db.collection("config").doc(DEDUP_DOC).set(
      { [`${kind}FiredAt`]: Date.now() }, { merge: true }
    );
  } catch (e) { console.warn("markFired failed:", e); }
}

/**
 * Releases every station to Free and clears waitlists / bookings.
 * @param {{ force?: boolean }} opts - pass { force: true } to bypass idempotency
 */
async function runReset(opts = {}) {
  // Skip if a reset fired in the last 6h. Lets redundant cron triggers
  // safely fire from multiple times (14:00, 14:30, 15:00 UTC).
  if (!opts.force) {
    const already = await alreadyFired("reset", 6 * 60 * 60 * 1000);
    if (already) {
      console.log(`⏭  reset already fired at ${new Date(already.firedAt).toISOString()} — skipping`);
      return { skipped: true, lastFiredAt: already.firedAt };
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
  await markFired("reset");
  console.log(`✅ daily-reset: released ${resetCount} station(s) to Free`);
  return { reset: resetCount };
}

module.exports = { runReset };
