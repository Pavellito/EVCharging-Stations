// POST /.netlify/functions/register-token { name, token }
const admin = require("firebase-admin");

if (!admin.apps.length) {
  const serviceAccount = require("./_serviceAccount.json");
  admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}

const fcm = admin.messaging();

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  try {
    const { name, token } = JSON.parse(event.body || "{}");
    if (!name || !token) {
      return { statusCode: 400, body: "name and token required" };
    }

    await fcm.subscribeToTopic([token], `user-${name}`);
    return { statusCode: 200, body: JSON.stringify({ ok: true }) };
  } catch (e) {
    console.error(e);
    return { statusCode: 500, body: e.message || "error" };
  }
};
