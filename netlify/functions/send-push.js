const admin = require("firebase-admin");

// ── Init Firebase Admin (once) ─────────────────────────────────────────────
// Service account is stored as a Base64 string in env, never as a file in git.
// To encode: cat your-service-account.json | base64
// Paste result into Netlify → Site settings → Environment variables as FIREBASE_SERVICE_ACCOUNT_BASE64
if (!admin.apps.length) {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_BASE64 env var is not set");
  const serviceAccount = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
  admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}

const db = admin.firestore();

// ── Auto-cleanup stale token from Firestore ────────────────────────────────
async function removeStaleToken(userName, staleToken) {
  try {
    const ref = db.collection("pushTokens").doc(userName);
    const snap = await ref.get();
    if (!snap.exists()) return;
    const data = snap.data();

    if (Array.isArray(data.tokens)) {
      const cleaned = data.tokens.filter((t) => t !== staleToken);
      await ref.update({ tokens: cleaned });
    } else if (data.token === staleToken) {
      await ref.update({ token: admin.firestore.FieldValue.delete() });
    }
    console.log(`🧹 Removed stale token for ${userName}`);
  } catch (e) {
    console.warn("Could not remove stale token:", e.message);
  }
}

// ── Handler ────────────────────────────────────────────────────────────────
exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  try {
    const { token, topic, title, body, clickUrl, data, userName } = JSON.parse(event.body || "{}");

    if (!token && !topic) {
      return { statusCode: 400, body: JSON.stringify({ error: "Missing token or topic" }) };
    }

    const msg = {
      notification: {
        title: title || "EV Charging",
        body: body || "Station update",
      },
      webpush: {
        headers: { Urgency: "high" },
        notification: {
          icon: "/logo.jpeg",
          badge: "/logo.jpeg",
          requireInteraction: true,
        },
        fcmOptions: clickUrl ? { link: clickUrl } : undefined,
      },
      data: data ? Object.fromEntries(Object.entries(data).map(([k, v]) => [k, String(v)])) : {},
    };

    if (token) msg.token = token;
    if (topic) msg.topic = topic;

    const id = await admin.messaging().send(msg);
    return { statusCode: 200, body: JSON.stringify({ id }) };

  } catch (e) {
    console.error("send-push error:", e);

    // ── Auto-cleanup invalid/unregistered tokens ───────────────────────────
    const isStale =
      e.code === "messaging/registration-token-not-registered" ||
      e.code === "messaging/invalid-registration-token" ||
      e.message?.includes("registration-token-not-registered") ||
      e.message?.includes("Requested entity was not found");

    if (isStale) {
      const { token, userName } = JSON.parse(event.body || "{}");
      if (token && userName) await removeStaleToken(userName, token);
      return { statusCode: 200, body: JSON.stringify({ skipped: true, reason: "stale_token_removed" }) };
    }

    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
