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

const { digestBody } = require("./dailyCopy");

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

/**
 * Personal Teams DM via the Power Automate HTTP trigger. Mirrors sendTeamsDM in
 * sessionCore.js — keep the two in step.
 *
 * The digest used to be push-only, which meant it reached whoever had granted
 * notification permission and nobody else: four of eleven people in prod. A DM
 * needs no permission and lands in Teams, so anyone with an email on file can be
 * reached whether or not they ever pressed the button.
 */
async function sendDM(email, title, message) {
  const webhookUrl = process.env.TEAMS_DM_WEBHOOK_URL;
  if (!webhookUrl || !email) return false;
  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ email, title: title || "EV Charging", message }),
    });
    return res.ok;
  } catch (e) {
    console.warn("digest DM failed:", e.message);
    return false;
  }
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

// Idempotency: date-based, NOT time-window-based.
// We compare against today's Israel calendar date so a fire at 22:00 yesterday
// doesn't block today's 08:00 fire — a 12h time window did exactly that bug.
const DEDUP_DOC = "cron-state";
function israelToday() {
  // en-CA gives "YYYY-MM-DD" which is sortable and unambiguous
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
}
async function alreadyFiredToday(kind) {
  try {
    const snap = await db.collection("config").doc(DEDUP_DOC).get();
    if (!snap.exists) return null;
    const data = snap.data() || {};
    if (data[`${kind}Date`] === israelToday()) {
      return { firedAt: data[`${kind}FiredAt`] || 0, date: data[`${kind}Date`] };
    }
    return null;
  } catch { return null; }
}
async function markFiredToday(kind) {
  try {
    await db.collection("config").doc(DEDUP_DOC).set(
      { [`${kind}Date`]: israelToday(), [`${kind}FiredAt`]: Date.now() },
      { merge: true }
    );
  } catch (e) { console.warn("markFired failed:", e); }
}

/**
 * Runs the digest.
 * @param {{ force?: boolean }} opts - pass { force: true } to bypass idempotency
 */
async function runDigest(opts = {}) {
  const t0 = Date.now();

  // Idempotency — skip if a digest already fired today (Israel calendar
  // date). Lets us safely fire from multiple cron triggers AND the client
  // fallback without duplicating, while letting tomorrow's morning fire
  // through even if a test fire happened late yesterday.
  if (!opts.force) {
    const already = await alreadyFiredToday("digest");
    if (already) {
      console.log(`⏭  digest already fired today (${already.date}) — skipping`);
      return { skipped: true, lastFiredAt: already.firedAt, date: already.date };
    }
  }

  // Stations, users and tokens in parallel. Tokens are fetched as one query
  // rather than a doc read per user, because the digest now needs to know who
  // *lacks* a token in order to route them to Teams instead.
  const [stationsSnap, usersSnap, tokensSnap] = await Promise.all([
    db.collection("stations").get(),
    db.collection("users").get(),
    db.collection("pushTokens").get(),
  ]);

  const stations = stationsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const free     = stations.filter((s) => s.status === "Free").length;
  const occupied = stations.filter((s) => s.status === "Occupied").length;
  const total    = stations.length;

  const hasToken = new Set(
    tokensSnap.docs
      .filter((d) => {
        const v = d.data();
        const list = Array.isArray(v.tokens) ? v.tokens : v.token ? [v.token] : [];
        return list.length > 0;
      })
      .map((d) => d.id)
  );

  // Today's bookings, per person, from the station documents — no extra reads.
  const startOfDay = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Jerusalem" }));
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = startOfDay.getTime() + 24 * 60 * 60 * 1000;
  const bookingsByUser = {};
  for (const st of stations) {
    for (const b of Array.isArray(st.bookings) ? st.bookings : []) {
      if (!b?.user || !b?.start || b.start >= endOfDay || Number(b.end) < Date.now()) continue;
      (bookingsByUser[b.user] ||= []).push({ ...b, stationName: st.name || st.id });
    }
  }
  for (const list of Object.values(bookingsByUser)) list.sort((a, b) => a.start - b.start);

  // Default-ON: only users who explicitly opted out are skipped
  const candidates = usersSnap.docs
    .map((d) => ({ name: d.id, ...d.data() }))
    .filter((u) => u.dailyDigest !== false)
    .filter((u) => !inQuietHours(u.quietHours));

  const title = "Good morning ⚡";

  // Push where possible, Teams DM where not. One channel each: someone with a
  // token does not also need a DM about the same thing.
  let pushed = 0, dms = 0, unreachable = 0;
  await Promise.all(candidates.map(async (u) => {
    const body = digestBody({ bookings: bookingsByUser[u.name] || [], free, total });
    if (hasToken.has(u.name)) {
      pushed += await sendToUser(u.name, title, body);
      return;
    }
    if (u.email) {
      // The channel post copy is ASCII-only; a DM is not, but the emoji in the
      // title comes from the push convention, so keep the DM plain.
      if (await sendDM(u.email, "EV Charging - good morning", body)) dms++;
      return;
    }
    unreachable++;
  }));

  // Record the run so other triggers TODAY no-op. Skip when force=true so
  // a manual test doesn't block the legitimate same-day fire.
  if (!opts.force) await markFiredToday("digest");

  const elapsed = Date.now() - t0;
  console.log(`📬 morning-digest: ${pushed} push, ${dms} Teams DM, ${unreachable} unreachable, across ${candidates.length} user(s) in ${elapsed}ms`);
  return { pushed, dms, unreachable, users: candidates.length, free, occupied, ms: elapsed };
}

module.exports = { runDigest };
