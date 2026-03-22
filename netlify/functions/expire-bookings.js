/**
 * expire-bookings — Netlify scheduled function (runs every minute).
 * Clears bookings whose bookingEnd time has passed.
 * Configure in netlify.toml with schedule = "* * * * *"
 */
const admin = require("firebase-admin");

if (!admin.apps.length) {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_BASE64 not set");
  const serviceAccount = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
  admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}

const db = admin.firestore();

exports.handler = async () => {
  const now         = Date.now();
  const stationsRef = db.collection("stations");
  const snapshot    = await stationsRef.get();

  const batch     = db.batch();
  let   expiredCount = 0;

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
};
