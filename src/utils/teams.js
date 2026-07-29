import { buildTeamsCard } from "./teamsCard";

/**
 * notifyTeams — posts a card to a Teams channel via the VITE_TEAMS_WEBHOOK_URL
 * webhook (a Power Automate "Workflows" trigger). Set it in .env and in Netlify.
 *
 * Takes an *event* rather than a status string; buildTeamsCard turns it into the
 * sentence a person would say plus only the facts that event changes, and folds
 * everything to ASCII because Power Automate mangles anything else. See
 * utils/teamsCard.js.
 *
 * @param {{ event: string, user: string, stationId: string, stationName?: string }} e
 */
export const notifyTeams = async (e) => {
  const body = buildTeamsCard(
    e,
    typeof window !== "undefined" ? window.location.origin : undefined
  );

  // Returns whether it actually posted. Most callers fire and forget — a failed
  // channel post must not break a charging session — but a caller that reports
  // "posted to the channel" back to a person needs to know if that is true.
  try {
    const res = await fetch('/.netlify/functions/send-teams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) console.warn('Teams webhook failed:', res.status, await res.text());
    return res.ok;
  } catch (err) {
    console.error('Teams notification error:', err);
    return false;
  }
};

/**
 * sendTeamsDM — sends a personal Teams DM to a user via Power Automate.
 * Looks up the user's email from Firestore users/{userName}.email
 */
const inQuietHours = (settings) => {
  if (!settings || settings.enabled === false) return false;
  const [sh, sm] = (settings.start || '22:00').split(':').map(Number);
  const [eh, em] = (settings.end   || '07:00').split(':').map(Number);
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const s = sh * 60 + sm;
  const e = eh * 60 + em;
  return s === e ? false : s < e ? cur >= s && cur < e : cur >= s || cur < e;
};

export const sendTeamsDM = async ({ db, userName, title, message }) => {
  if (!userName) return;
  try {
    const { getDoc, doc } = await import('firebase/firestore');
    const snap = await getDoc(doc(db, 'users', userName));
    if (!snap.exists()) return;
    const data  = snap.data();
    if (inQuietHours(data.quietHours)) return;
    const email = data.email;
    if (!email) return; // user hasn't set their email yet

    await fetch('/.netlify/functions/send-teams-dm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, title, message }),
    });
  } catch (err) {
    console.error('Teams DM error:', err);
  }
};
