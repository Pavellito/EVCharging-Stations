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

// Idempotency: skip if we already fired in the last `windowMs`. Returns
// { firedAt } from Firestore so the caller can include it in the response.
const DEDUP_DOC = "cron-state";
async function alreadyFired(kind, windowMs) {
  try {
    const snap = await db.collection("config").doc(DEDUP_DOC).get();
    if (!snap.exists) return null;
    const lastAt = snap.data()?.[`${kind}FiredAt`] || 0;
    if (Date.now() - lastAt < windowMs) return { firedAt: lastAt };
    return null;
  } catch { return null; }
}
async function markFired(kind) {
  try {
    await db.collection("config").doc(DEDUP_DOC).set(
      { [`${kind}FiredAt`]: Date.now() }, { merge: true }
    );
  } catch (e) { console.warn("markFired failed:", e); }
}

/**
 * Runs the digest.
 * @param {{ force?: boolean }} opts - pass { force: true } to bypass idempotency
 */
async function runDigest(opts = {}) {
  const t0 = Date.now();

  // Idempotency — skip if a digest fired in the last 12h. Lets us safely
  // fire from multiple cron triggers (05:00, 05:30, 06:00 UTC) without
  // sending duplicate pushes. GitHub Actions delays no longer matter.
  if (!opts.force) {
    const already = await alreadyFired("digest", 12 * 60 * 60 * 1000);
    if (already) {
      console.log(`⏭  digest already fired at ${new Date(already.firedAt).toISOString()} — skipping`);
      return { skipped: true, lastFiredAt: already.firedAt };
    }
  }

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

  // Record the run so redundant cron triggers within the next 12h no-op.
  await markFired("digest");

  const elapsed = Date.now() - t0;
  console.log(`📬 morning-digest: pushed to ${pushed} device(s) across ${candidates.length} user(s) in ${elapsed}ms`);
  return { pushed, users: candidates.length, free, occupied, ms: elapsed };
}

module.exports = { runDigest };
