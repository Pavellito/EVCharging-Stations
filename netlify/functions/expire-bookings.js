/**
 * expire-bookings — Netlify scheduled function (every 2 min, 08:00-19:59 IDT, Sun-Thu).
 * Clears bookings whose bookingEnd time has passed.
 * Configure in netlify.toml with schedule = "*/2 5-16 * * 0-4" (keep both in sync)
 */
const { schedule } = require("@netlify/functions");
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

exports.handler = schedule("*/2 5-16 * * 0-4", async () => {
  const now         = Date.now();
  const stationsRef = db.collection("stations");
  const snapshot    = await stationsRef.get();

  const batch     = db.batch();
  let   expiredCount = 0;

  const ONE_HOUR = 60 * 60 * 1000;

  snapshot.docs.forEach((docSnap) => {
    const data = docSnap.data();

    // Expire Booking status when bookingEnd is in the past
    if (data.status === "Booking" && data.booking?.time) {
      const bookingEnd = new Date(data.booking.time).getTime();
      if (bookingEnd < now) {
        batch.update(docSnap.ref, {
          status:  "Free",
          booking: null,
        });
        expiredCount++;
        console.log(`📅 Expired booking on ${data.name}`);
      }
    }

    // Prune scheduled bookings whose end time was > 1h ago
    if (Array.isArray(data.bookings) && data.bookings.length > 0) {
      const cutoff = now - ONE_HOUR;
      const kept   = data.bookings.filter((b) => Number(b?.end) > cutoff);
      if (kept.length !== data.bookings.length) {
        batch.update(docSnap.ref, { bookings: kept });
        const removed = data.bookings.length - kept.length;
        expiredCount += removed;
        console.log(`🧹 Pruned ${removed} stale booking(s) on ${data.name}`);
      }
    }

    // Also auto-free any Occupied station with no recent update (stuck > 12h)
    if (data.status === "Occupied" && data.timestamp) {
      const twelveHours = 12 * 60 * 60 * 1000;
      if (now - data.timestamp > twelveHours) {
        batch.update(docSnap.ref, {
          status:             "Free",
          user:               "",
          timestamp:          null,
          duration:           null,
          comingSoonNotified: false,
        });
        expiredCount++;
        console.log(`🔧 Auto-freed stuck station: ${data.name}`);
      }
    }
  });

  if (expiredCount > 0) await batch.commit();
  console.log(`✅ expire-bookings: processed ${expiredCount} station(s)`);

  return { statusCode: 200, body: JSON.stringify({ expired: expiredCount }) };
});

