// POST /.netlify/functions/register-token { name, token }
const admin = require("firebase-admin");

if (!admin.apps.length) {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_BASE64 not set");
  const serviceAccount = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
  admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }
  try {
    const { name, token } = JSON.parse(event.body || "{}");
    if (!name || !token) {
      return { statusCode: 400, body: "name and token required" };
    }
    await admin.messaging().subscribeToTopic([token], `user-${name}`);
    return { statusCode: 200, body: JSON.stringify({ ok: true }) };
  } catch (e) {
    console.error(e);
    return { statusCode: 500, body: e.message || "error" };
  }
};
