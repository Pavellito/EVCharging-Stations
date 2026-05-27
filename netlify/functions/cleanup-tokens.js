/**
 * cleanup-tokens — Netlify scheduled function (runs daily at 3 AM).
 * Validates all FCM tokens in Firestore and removes stale/unregistered ones.
 * Configure in netlify.toml with schedule = "0 3 * * *"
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

const db        = admin.firestore();
const messaging = admin.messaging();

const isStaleError = (code) =>
  code === "messaging/registration-token-not-registered" ||
  code === "messaging/invalid-registration-token";

async function validateToken(token) {
  try {
    await messaging.send({ token, data: { type: "ping" } }, /* dryRun= */ true);
    return true;
  } catch (e) {
    return !isStaleError(e.code);
  }
}

exports.handler = schedule("0 3 * * *", async () => {
  const snapshot    = await db.collection("pushTokens").get();
  let   removedCount = 0;

  for (const docSnap of snapshot.docs) {
    const data    = docSnap.data();
    const userName = docSnap.id;
    const batch   = db.batch();
    let   changed = false;

    if (Array.isArray(data.tokens)) {
      const valid = [];
      for (const token of data.tokens) {
        const ok = await validateToken(token);
        if (ok) valid.push(token);
        else    { removedCount++; console.log(`🧹 Removed stale token for ${userName}`); }
      }
      if (valid.length !== data.tokens.length) {
        batch.update(docSnap.ref, { tokens: valid });
        changed = true;
      }
    } else if (data.token) {
      const ok = await validateToken(data.token);
      if (!ok) {
        batch.update(docSnap.ref, { token: admin.firestore.FieldValue.delete() });
        removedCount++;
        changed = true;
        console.log(`🧹 Removed stale single token for ${userName}`);
      }
    }

    if (changed) await batch.commit();
  }

  console.log(`✅ cleanup-tokens: removed ${removedCount} stale token(s)`);
  return { statusCode: 200, body: JSON.stringify({ removed: removedCount }) };
});
