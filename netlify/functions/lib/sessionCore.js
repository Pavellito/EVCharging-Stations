/**
 * sessionCore — server-side "coming soon" + overdue notification engine.
 *
 * WHY THIS EXISTS
 * This logic used to live in a setInterval(1000) inside useStationLogic, which
 * meant it ran once per station card, in every open browser. Two consequences:
 *
 *   1. Duplicate sends. The personal overdue reminder was deduped by
 *      `lastOverdueAt` — React state, local to one tab. Three colleagues with
 *      the app open meant the overdue user got three pushes, three Teams DMs
 *      and three inbox rows every five minutes.
 *   2. Nothing fired when nobody had the app open — which is exactly when a
 *      "please move your car" reminder matters most.
 *
 * Running it here fixes both: one process, one clock, dedup flags written to
 * Firestore rather than component state.
 *
 * Mirrors the structure of digestCore.js (self-contained admin init, exported
 * run* function, thin handler on top).
 */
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

const FIVE_MIN_MS  = 5 * 60 * 1000;
const COMING_SOON_WINDOW_SEC = 300;

// ── Notification plumbing ──────────────────────────────────────────────────

/**
 * Quiet hours, evaluated in Israel time.
 *
 * Note this deliberately differs from the client helpers in utils/push.js and
 * utils/teams.js, which use the *device's* local clock — wrong for anyone
 * travelling. Server-side we always resolve against Asia/Jerusalem, matching
 * digestCore.
 */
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

/** Fetch a user doc once and reuse it for the quiet-hours check and email lookup. */
async function getUser(userName) {
  if (!userName) return null;
  try {
    const snap = await db.collection("users").doc(userName).get();
    return snap.exists ? snap.data() : null;
  } catch { return null; }
}

/** Push to every registered device for a user, pruning tokens FCM rejects. */
async function sendPush(userName, title, body, kind) {
  const tokenSnap = await db.collection("pushTokens").doc(userName).get();
  if (!tokenSnap.exists) return 0;
  const data   = tokenSnap.data();
  const tokens = Array.isArray(data.tokens) ? data.tokens : data.token ? [data.token] : [];
  if (tokens.length === 0) return 0;

  let sent = 0;
  await Promise.all(tokens.map(async (token) => {
    try {
      await admin.messaging().send({
        token,
        notification: { title, body },
        webpush: {
          headers: { Urgency: "high" },
          notification: { icon: "/logo.jpeg", badge: "/logo.jpeg" },
        },
        data: { kind },
      });
      sent++;
    } catch (e) {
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

/** Personal Teams DM via the Power Automate HTTP trigger. */
async function sendTeamsDM(email, title, message) {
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
    console.warn("Teams DM failed:", e.message);
    return false;
  }
}

/**
 * Fold to plain ASCII. The Power Automate "Workflows" trigger mangles anything
 * else on ingestion (emoji -> "?", em dash -> U+FFFD), and a Hebrew station name
 * would arrive as mojibake. Mirror of ascii() in src/utils/teamsCard.js.
 */
function ascii(s) {
  return String(s == null ? "" : s)
    .replace(/[‐-―]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/[←-⇿]/g, "->")
    .replace(/·/g, "-")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function hhmm(ms) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** 90 -> "1h 30m". Mirror of fmtDuration() in src/utils/teamsCard.js. */
function fmtDuration(min) {
  const m = Math.max(0, Math.round(Number(min) || 0));
  const h = Math.floor(m / 60);
  return h ? (m % 60 ? `${h}h ${m % 60}m` : `${h}h`) : `${m}m`;
}

/**
 * Post an escalation card to the Teams channel.
 *
 * Adaptive Card in the Power Automate "Workflows" envelope, mirroring
 * buildTeamsCard() in src/utils/teamsCard.js — keep the two in step. The client
 * owns starts, releases, extends and bookings; this owns overdue.
 *
 * The card names the rung of the ladder this is and what the next one does, so
 * the escalation is legible to the channel without anyone reading this file.
 * Text is folded to ASCII: the trigger mangles the rest on ingestion regardless
 * of card format.
 */
async function notifyTeamsChannel({ stationName, user, endedAt, overdueMin, level, waiting }) {
  // send-teams.js reads VITE_TEAMS_WEBHOOK_URL — the VITE_ prefix is a
  // leftover from when this was called from the browser. Accept the
  // unprefixed name too so the variable can be renamed without a code change.
  const webhookUrl = process.env.TEAMS_WEBHOOK_URL || process.env.VITE_TEAMS_WEBHOOK_URL;
  if (!webhookUrl) return false;

  const appUrl = process.env.APP_URL || process.env.URL;   // Netlify sets URL
  const title = level >= 3
    ? `URGENT: ${user} is over at ${stationName}`
    : `${user} is over at ${stationName}`;
  const nextStep = {
    1: "At 20 min over, everyone waiting gets a direct message.",
    2: "At 30 min over this goes out again, marked urgent.",
    3: "This is the last automatic message.",
  }[level] || "";

  const facts = [
    { title: "Slot ended", value: `${hhmm(endedAt)} (${fmtDuration(overdueMin)} ago)` },
    { title: "Waiting", value: waiting?.length ? `${waiting.length} - ${waiting.join(", ")}` : "nobody" },
    { title: "Asked to", value: "unplug and move the car" },
    ...(nextStep ? [{ title: "If nothing changes", value: nextStep }] : []),
  ].map((f) => ({ title: ascii(f.title), value: ascii(f.value) })).filter((f) => f.value);

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        type: "message",
        attachments: [{
          contentType: "application/vnd.microsoft.card.adaptive",
          contentUrl: null,
          content: {
            $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
            type: "AdaptiveCard",
            version: "1.4",
            msteams: { width: "Full" },
            body: [
              {
                type: "Container",
                style: "attention",
                bleed: true,
                items: [{
                  type: "TextBlock", text: ascii(title),
                  weight: "Bolder", size: "Medium", wrap: true,
                }],
              },
              {
                type: "TextBlock", text: ascii(`${fmtDuration(overdueMin)} over`),
                size: "ExtraLarge", weight: "Bolder", color: "Attention",
                spacing: "Medium", wrap: true,
              },
              { type: "FactSet", facts, spacing: "Small" },
            ],
            ...(appUrl ? {
              actions: [{ type: "Action.OpenUrl", title: "Open EV Charging", url: appUrl }],
            } : {}),
          },
        }],
      }),
    });
    if (!res.ok) console.warn("Teams channel post rejected:", res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.warn("Teams channel post failed:", e.message);
    return false;
  }
}

/** Write to notifications/{userName}/items — same shape the bell drawer reads. */
async function writeInboxItem(userName, type, title, body) {
  if (!userName) return;
  try {
    await db.collection("notifications").doc(userName).collection("items").add({
      type, title, body,
      createdAt: Date.now(),
      readAt: null,
    });
  } catch (e) {
    console.warn("inbox write failed:", e.message);
  }
}

/**
 * Deliver one notification to one person across the channels it warrants.
 *
 * Channel policy — the client previously fired all four for every event, which
 * is why the app felt noisy:
 *   inbox  — always. It is passive; nothing buzzes.
 *   push   — only when the user must act.
 *   dm     — only for things that block someone else.
 * Quiet hours suppress push and DM but never the inbox, so nothing is lost,
 * it just waits until morning.
 *
 * The DM channel is default-ON and opted out of with teamsDm:false, matching
 * digestCore's dailyDigest. The Me screen offers that switch, so it has to gate
 * something here or it would be a control that does nothing.
 */
async function deliver({ userName, type, title, body, push = false, dm = false }) {
  if (!userName) return;

  await writeInboxItem(userName, type, title, body);
  if (!push && !dm) return;

  const user  = await getUser(userName);
  const quiet = inQuietHours(user?.quietHours);
  if (quiet) return;

  const jobs = [];
  if (push) jobs.push(sendPush(userName, title, body, type));
  if (dm && user?.email && user.teamsDm !== false) jobs.push(sendTeamsDM(user.email, title, body));
  await Promise.all(jobs);
}

// ── The sweep ──────────────────────────────────────────────────────────────

/**
 * Escalation tiers, by minutes overdue. Unchanged from the client version.
 *   1 → 10 min: channel ping naming the user
 *   2 → 20 min: channel ping + DM every waiter
 *   3 → 30 min: final urgent channel ping
 */
function tierFor(overdueMin) {
  if (overdueMin >= 30) return 3;
  if (overdueMin >= 20) return 2;
  if (overdueMin >= 10) return 1;
  return 0;
}

async function checkStation(station, now) {
  const { id, name, status, timestamp, duration, user } = station;
  const actions = [];

  if (status !== "Occupied" || !timestamp || !duration) return actions;

  const elapsedSec   = (now - timestamp) / 1000;
  const totalSec     = duration * 60;
  const remainingSec = totalSec - elapsedSec;
  const waitingList  = Array.isArray(station.waitingList) ? station.waitingList : [];
  const ref          = db.collection("stations").doc(id);

  // ── A. Coming soon — warn the next person ~5 min out ─────────────────────
  if (remainingSec <= COMING_SOON_WINDOW_SEC && remainingSec > 0 &&
      waitingList.length > 0 && !station.comingSoonNotified) {

    // Claim the flag transactionally. Netlify can overlap invocations if one
    // run is slow, and a plain update would let both send.
    const claimed = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists || snap.data().comingSoonNotified) return false;
      tx.update(ref, { comingSoonNotified: true });
      return true;
    });

    if (claimed) {
      const nextUser = waitingList[0];
      await deliver({
        userName: nextUser.name,
        type:  "coming-soon",
        title: "Get Ready! ⚡",
        body:  `${name} frees up in 5 mins. You're next!`,
        push:  true,
        dm:    true,
      });
      actions.push(`coming-soon:${name}->${nextUser.name}`);
    }
  }

  if (elapsedSec < totalSec) return actions;

  // ── B1. Personal reminder every 5 min ────────────────────────────────────
  // Deduped via Firestore, not local state. This is the fix for the duplicate
  // notification bug — the flag is now shared by definition.
  const lastNotified = station.lastOverdueNotifiedAt || 0;
  if (user && now - lastNotified >= FIVE_MIN_MS) {
    const claimed = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return false;
      const stored = snap.data().lastOverdueNotifiedAt || 0;
      if (now - stored < FIVE_MIN_MS) return false;
      tx.update(ref, { lastOverdueNotifiedAt: now });
      return true;
    });

    if (claimed) {
      await deliver({
        userName: user,
        type:  "time-up",
        title: "Time's Up! 🔌",
        body:  `Charging finished at ${name}. Please move your car.`,
        push:  true,
        dm:    true,
      });
      actions.push(`overdue-reminder:${name}->${user}`);
    }
  }

  // ── B2. Channel escalation, once per tier ────────────────────────────────
  const overdueMin   = Math.floor((elapsedSec - totalSec) / 60);
  const nextLevel    = tierFor(overdueMin);
  const currentLevel = station.escalationLevel || 0;
  if (nextLevel <= currentLevel) return actions;

  const claimed = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return false;
    const stored = snap.data().escalationLevel || 0;
    if (nextLevel <= stored) return false;
    tx.update(ref, { escalationLevel: nextLevel });
    return true;
  });
  if (!claimed) return actions;

  const waiterNames = waitingList.map((w) => w.name).filter(Boolean);

  // One card shape for all three rungs; the card itself says which rung it is
  // and what the next one does. Copy is folded to ASCII inside.
  const card = {
    stationName: name, user: user || "Unknown",
    endedAt: timestamp + totalSec * 1000,
    overdueMin, level: nextLevel, waiting: waiterNames,
  };

  if (nextLevel === 1) {
    await notifyTeamsChannel(card);
  } else if (nextLevel === 2) {
    await notifyTeamsChannel(card);
    await Promise.all(waiterNames.map((waiter) => deliver({
      userName: waiter,
      type:  "station-blocked",
      title: "Station blocked ⚠️",
      body:  `${name} is occupied past its slot by ${user}. We've escalated - hang tight.`,
      dm:    true,
    })));
  } else if (nextLevel === 3) {
    await notifyTeamsChannel(card);
  }
  actions.push(`escalation-${nextLevel}:${name}`);

  return actions;
}

/**
 * Sweep every station once.
 *
 * Stations are processed in parallel but each is independently try/caught, so
 * one malformed document cannot take the whole run down — the old client loop
 * had a single try around everything.
 */
async function runSessionChecks() {
  const t0  = Date.now();
  const now = t0;

  const snapshot = await db.collection("stations").get();
  const stations = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

  // Cheap exit on the common case: nothing occupied means nothing to check.
  // This runs every minute, so most invocations should end here.
  const occupied = stations.filter((s) => s.status === "Occupied");
  if (occupied.length === 0) {
    return { checked: stations.length, occupied: 0, actions: [], ms: Date.now() - t0 };
  }

  const results = await Promise.all(occupied.map(async (station) => {
    try {
      return await checkStation(station, now);
    } catch (e) {
      console.error(`check failed for station ${station.id}:`, e.message);
      return [];
    }
  }));

  const actions = results.flat();
  const ms      = Date.now() - t0;

  if (actions.length > 0) {
    console.log(`🔔 check-sessions: ${actions.length} action(s) in ${ms}ms -> ${actions.join(", ")}`);
  }

  return { checked: stations.length, occupied: occupied.length, actions, ms };
}

module.exports = { runSessionChecks };
