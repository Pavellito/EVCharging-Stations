/**
 * daily-reset — scheduled function.
 * Fires at 15:00 UTC (18:00 Israel time, IDT). Releases all stations to Free
 * and clears waitlists/bookings. Schedule declared inline via the
 * @netlify/functions schedule() wrapper. Manual testing goes through run-reset.js.
 */
const { schedule } = require("@netlify/functions");
const { runReset } = require("./lib/resetCore");

exports.handler = schedule("0 15 * * *", async () => {
  const result = await runReset();
  return { statusCode: 200, body: JSON.stringify(result) };
});
