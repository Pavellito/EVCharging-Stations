/**
 * sendPush — sends a push notification via the Netlify function.
 * Pass userName so the server can auto-clean stale tokens on failure.
 */
export const sendPush = async ({ token, topic, title, body, clickUrl, data, userName }) => {
  try {
    const res = await fetch("/.netlify/functions/send-push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, topic, title, body, clickUrl, data, userName }),
    });
    if (!res.ok) {
      console.warn("⚠️ Push send failed:", await res.text());
    }
  } catch (err) {
    console.error("❌ Error calling send-push function:", err);
  }
};

/**
 * sendPushToUser — looks up all FCM tokens for a user and sends to all of them.
 * Supports both legacy single-token and new multi-device tokens[] format.
 */
// Returns true if current local time falls within the user's quiet hours window.
const inQuietHours = (settings) => {
  if (!settings || settings.enabled === false) return false;
  const startStr = settings.start || "22:00";
  const endStr   = settings.end   || "07:00";
  const [sh, sm] = startStr.split(":").map(Number);
  const [eh, em] = endStr.split(":").map(Number);
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const s   = sh * 60 + sm;
  const e   = eh * 60 + em;
  return s === e ? false : s < e ? cur >= s && cur < e : cur >= s || cur < e;
};

export const sendPushToUser = async ({ db, userName, title, body, clickUrl, data }) => {
  if (!userName) return;
  try {
    const { getDoc, doc } = await import("firebase/firestore");

    // Respect quiet hours
    try {
      const userSnap = await getDoc(doc(db, "users", userName));
      if (userSnap.exists() && inQuietHours(userSnap.data().quietHours)) return;
    } catch {}

    const snap = await getDoc(doc(db, "pushTokens", userName));
    if (!snap.exists()) return;

    const tokenData = snap.data();
    const tokens = Array.isArray(tokenData.tokens)
      ? tokenData.tokens
      : tokenData.token
      ? [tokenData.token]
      : [];

    await Promise.all(
      tokens.map((token) =>
        sendPush({ token, title, body, clickUrl, data, userName })
      )
    );
  } catch (err) {
    console.error("❌ sendPushToUser error:", err);
  }
};
