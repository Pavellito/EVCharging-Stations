const functions = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();

// Send FCM push to a specific user
const sendFcmNotificationToUser = async (userId, { title, body }) => {
  try {
    const userDoc = await admin.firestore().collection("users").doc(userId).get();
    const token = userDoc.data()?.token;
    if (!token) {
      console.warn(`No push token found for user ${userId}`);
      return;
    }

    const message = {
      notification: { title, body },
      data: { sound: "/sounds/release-reminder-friendly.mp3" },
      token,
    };

    await admin.messaging().send(message);
    console.log(`✅ FCM sent to ${userId}`);
  } catch (err) {
    console.error(`❌ Failed FCM to ${userId}:`, err);
  }
};

// Broadcast FCM to all users
const sendFcmToAllUsers = async ({ title, body }) => {
  const usersSnapshot = await admin.firestore().collection("users").get();

  const messages = usersSnapshot.docs
    .map(doc => {
      const token = doc.data()?.token;
      if (!token) return null;
      return {
        notification: { title, body },
        data: { sound: "/sounds/release-reminder-friendly.mp3" },
        token,
      };
    })
    .filter(Boolean);

  const response = await admin.messaging().sendAll(messages);
  console.log(`📨 Sent ${response.successCount}/${messages.length} FCM push notifications`);
};

// Enforce GCFv1 by adding `.region("us-central1")`
exports.notifyStationStatus = functions
  .region("us-central1")
  .firestore
  .document("stations/{stationId}")
  .onUpdate(async (change, context) => {
    const before = change.before.data();
    const after = change.after.data();

    if (before.status === after.status) return null;

    const stationName = after.name || context.params.stationId;
    const status = after.status;
    const userName = after.occupiedBy || after.lastChangedBy || "Unknown";

    // Simulated Teams log
    console.log(`📨 Teams: ${userName} changed ${stationName} to ${status}`);

    // Mirror with FCM push
    await sendFcmToAllUsers({
      title: `🔄 ${stationName} is now ${status}`,
      body: `${userName} updated the station status.`,
    });

    return null;
  });