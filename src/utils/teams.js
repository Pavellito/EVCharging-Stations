// Status → emoji map
const STATUS_EMOJI = {
  Occupied:         '🔌',
  Free:             '✅',
  Waiting:          '⏳',
  LeftWaiting:      '👋',
  NextUp:           '🔔',
  ComingSoon:       '⚡',
  Overdue:          '⏰',
  BookingCancelled: '❌',
  ConfirmedTurn:    '✅',
  Maintenance:      '🔧',
};

/**
 * notifyTeams — posts an Adaptive Card directly to a Teams incoming webhook.
 * Set VITE_TEAMS_WEBHOOK_URL in your .env (and in Netlify env vars for prod).
 *
 * @param {{ stationId: string, status: string, user: string, duration?: number, message?: string }} payload
 */
export const notifyTeams = async ({ stationId, status, user, duration, message }) => {

  const emoji   = STATUS_EMOJI[status] || '📡';
  const summary = message || `${emoji} ${user} — ${status} at ${stationId}`;
  const durationText = duration ? `${duration} min` : undefined;

  // Teams Adaptive Card (MessageCard format — widest compatibility)
  const body = {
    "@type":      "MessageCard",
    "@context":   "https://schema.org/extensions",
    summary,
    themeColor:   status === 'Free' ? '10b981' : status === 'Occupied' ? 'ef4444' : '3b82f6',
    sections: [
      {
        activityTitle:    `${emoji} EV Charging — ${status}`,
        activitySubtitle: stationId,
        facts: [
          { name: 'User',     value: user },
          { name: 'Status',   value: status },
          ...(durationText ? [{ name: 'Duration', value: durationText }] : []),
          ...(message       ? [{ name: 'Message',  value: message }]     : []),
        ],
      },
    ],
  };

  try {
    const res = await fetch('/.netlify/functions/send-teams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) console.warn('⚠️ Teams webhook failed:', res.status, await res.text());
  } catch (err) {
    console.error('❌ Teams notification error:', err);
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
    console.error('❌ Teams DM error:', err);
  }
};
