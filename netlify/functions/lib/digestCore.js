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

// Quiet hours helper (mirrors the client-side check, evaluated in Israel time)
function inQuietHours(settings) {
  if (!settings || settings.enabled === false) return false;
  const [sh, sm] = (settings.start || "22:00").split(":").map(Number);
  const [eh, em] = (settings.end   || "07:00").split(":").map(Number);
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Jerusalem" }));
  const cur = now.getHours() * 60 + now.getMinutes();
  const s = sh * 60 + sm;
  const e = eh * 60 + em;
  return s === e ? false : s < e ? cur >= s && cur < e : cur >= s || cur < e;
}

async function sendToUser(userName, title, body) {
  const tokenSnap = await db.collection("pushTokens").doc(userName).get();
  if (!tokenSnap.exists) return 0;
  const data = tokenSnap.data();
  const tokens = Array.isArray(data.tokens) ? data.tokens : data.token ? [data.token] : [];
  if (tokens.length === 0) return 0;

  const msg = {
    notification: { title, body },
    webpush: {
      headers: { Urgency: "high" },
      notification: { icon: "/logo.jpeg", badge: "/logo.jpeg" },
    },
    data: { kind: "daily-digest" },
  };

  let sent = 0;
  await Promise.all(tokens.map(async (token) => {
    try { await admin.messaging().send({ ...msg, token }); sent++; }
    catch (e) {
      if (e.code === "messaging/registration-token-not-registered" ||
          e.code === "messaging/invalid-registration-token") {
        try {
          await db.collection("pushTokens").doc(userName).update({
            tokens: admin.firestore.FieldValue.arrayRemove(token),
          });
        } catch {}
      }
    }
  }));
  return sent;
}

/** Runs the digest. Returns a result object with counts. */
async function runDigest() {
  const t0 = Date.now();

  // Fetch stations + users in parallel (was sequential — saved ~500ms)
  const [stationsSnap, usersSnap] = await Promise.all([
    db.collection("stations").get(),
    db.collection("users").get(),
  ]);

  const stations = stationsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const free     = stations.filter((s) => s.status === "Free").length;
  const occupied = stations.filter((s) => s.status === "Occupied").length;
  const total    = stations.length;

  // Default-ON: only users who explicitly opted out are skipped
  const candidates = usersSnap.docs
    .map((d) => ({ name: d.id, ...d.data() }))
    .filter((u) => u.dailyDigest !== false)
    .filter((u) => !inQuietHours(u.quietHours));

  const title = "Good morning ⚡";
  const body  = `${free} of ${total} stations are free right now. ${occupied} in use.`;

  // Parallelize FCM sends. With N users serial this was ~N seconds and
  // tripped the Netlify 10s function timeout (HTTP 502). Promise.all
  // collapses that to ~1s regardless of how many users opted in.
  const results = await Promise.all(candidates.map((u) => sendToUser(u.name, title, body)));
  const pushed  = results.reduce((a, b) => a + b, 0);

  const elapsed = Date.now() - t0;
  console.log(`📬 morning-digest: pushed to ${pushed} device(s) across ${candidates.length} user(s) in ${elapsed}ms`);
  return { pushed, users: candidates.length, free, occupied, ms: elapsed };
}

module.exports = { runDigest };
