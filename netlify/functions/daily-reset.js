/**
 * daily-reset — Netlify scheduled function.
 * Releases ALL stations to "Free" every day at 18:00 Israel time.
 * Israel is UTC+2 in winter (IST) and UTC+3 in summer (IDT).
 * Schedule is set to 15:00 UTC which is 18:00 IDT (summer).
 * Adjust to "0 16 * * *" for winter (IST) if needed.
 * Configure in netlify.toml with schedule = "0 15 * * *"
 */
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

exports.handler = async () => {
  const stationsRef = db.collection("stations");
  const snapshot    = await stationsRef.get();

  const batch    = db.batch();
  let resetCount = 0;

  snapshot.docs.forEach((docSnap) => {
    const data = docSnap.data();

    // Conditions that warrant a reset:
    //  - station isn't already Free
    //  - station IS Free but has lingering waitlist entries from earlier in the day
    //  - station has expired-but-not-cleared booking arrays
    const hasWaitlist = Array.isArray(data.waitingList) && data.waitingList.length > 0;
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
  console.log(`✅ daily-reset: released ${resetCount} station(s) to Free`);

  return { statusCode: 200, body: JSON.stringify({ reset: resetCount }) };
};
