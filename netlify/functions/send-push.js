// netlify/functions/send-push.js
const admin = require("firebase-admin");

if (!admin.apps.length) {
  const serviceAccount = require("./_serviceAccount.json");
  admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}

exports.handler = async (event) => {
  try {
    if (event.httpMethod !== "POST") {
      return { statusCode: 405, body: "Method Not Allowed" };
    }
    const { token, topic, title, body, clickUrl, data } = JSON.parse(event.body || "{}");

    if (!token && !topic) {
      return { statusCode: 400, body: JSON.stringify({ error: "Missing token or topic" }) };
    }

    const msg = {
      notification: { title: title || "EV Charging", body: body || "Update" },
      webpush: {
        fcmOptions: clickUrl ? { link: clickUrl } : undefined,
        notification: { icon: "/favicon.ico" },
      },
      data: data || {},
    };

    if (token) msg.token = token;
    if (topic) msg.topic = topic;

    const id = await admin.messaging().send(msg);
    return { statusCode: 200, body: JSON.stringify({ id }) };
  } catch (e) {
    console.error(e);
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
