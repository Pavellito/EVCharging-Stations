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
  const webhookUrl = import.meta.env.VITE_TEAMS_WEBHOOK_URL;
  if (!webhookUrl) return; // silently skip if not configured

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
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) console.warn('⚠️ Teams webhook failed:', res.status, await res.text());
  } catch (err) {
    console.error('❌ Teams notification error:', err);
  }
};
