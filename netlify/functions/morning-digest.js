/**
 * morning-digest — scheduled function.
 * Fires at 05:00 UTC (08:00 Israel time, IDT). Schedule is declared inline
 * via the @netlify/functions schedule() wrapper so Netlify reliably registers
 * the cron at deploy time. Manual testing goes through run-digest.js.
 */
const { schedule } = require("@netlify/functions");
const { runDigest } = require("./lib/digestCore");

exports.handler = schedule("0 5 * * *", async () => {
  const result = await runDigest();
  return { statusCode: 200, body: JSON.stringify(result) };
});
