/**
 * check-sessions — Netlify scheduled function (every 2 min, 08:00-19:59 IDT, Sun-Thu).
 *
 * Sends "coming soon" warnings and overdue reminders/escalations. Previously
 * this ran client-side in a 1-second interval per station card per open
 * browser; see lib/sessionCore.js for why that had to move.
 *
 * Schedule is declared in netlify.toml under [functions.check-sessions].
 * Also accepts POST for manual testing:
 *   curl -X POST https://<site>/.netlify/functions/check-sessions
 */
const { schedule } = require("@netlify/functions");
const { runSessionChecks } = require("./lib/sessionCore");

const run = async () => {
  try {
    const result = await runSessionChecks();
    return { statusCode: 200, body: JSON.stringify(result) };
  } catch (e) {
    console.error("check-sessions failed:", e);
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};

// Netlify invokes the scheduled export; the manual POST path shares the same body.
exports.handler = schedule("*/2 5-16 * * 0-4", run);

