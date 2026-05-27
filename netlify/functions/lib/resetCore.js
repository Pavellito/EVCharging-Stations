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

/** Releases every station to Free and clears waitlists / bookings. */
async function runReset() {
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
  console.log(`✅ daily-reset: released ${resetCount} station(s) to Free`);
  return { reset: resetCount };
}

module.exports = { runReset };
