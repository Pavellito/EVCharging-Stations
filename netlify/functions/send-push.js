// netlify/functions/send-push.js
import admin from "firebase-admin";

let app;
if (!admin.apps.length) {
  app = admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    }),
  });
} else {
  app = admin.app();
}

export async function handler(event) {
  try {
    if (event.httpMethod !== "POST") {
      return { statusCode: 405, body: "Method Not Allowed" };
    }
    const { token, title, body, clickUrl, data } = JSON.parse(event.body || "{}");

    if (!token || typeof token !== "string") {
      return { statusCode: 400, body: JSON.stringify({ error: "Missing token" }) };
    }

    const msg = {
      token,
      notification: { title: title || "EV Charging", body: body || "Update" },
      webpush: {
        fcmOptions: clickUrl ? { link: clickUrl } : undefined,
        notification: { icon: "/favicon.ico" },
      },
      data: data || {},
    };

    const id = await admin.messaging().send(msg);
    return { statusCode: 200, body: JSON.stringify({ id }) };
  } catch (e) {
    console.error(e);
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
}
