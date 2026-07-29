/**
 * daily-reset — plain HTTP function.
 *
 * Triggered by the GitHub Actions workflow (.github/workflows/cron.yml), which
 * POSTs here at 14:00, 14:20 and 14:40 UTC — 17:00 Israel time, three times
 * because Actions skips schedules under load and runReset dedups by Israel
 * calendar date. Also callable from the admin "Run reset now" button.
 *
 * The comment here used to say 15:00 UTC / 18:00 Israel, which matched neither
 * the workflow nor reality. Worth being exact about when a job that ends live
 * sessions runs.
 */
const { runReset } = require("./lib/resetCore");

exports.handler = async (event) => {
  try {
    const force = (event?.queryStringParameters?.force === "1");
    const result = await runReset({ force });
    return { statusCode: 200, body: JSON.stringify(result) };
  } catch (e) {
    console.error("daily-reset error:", e);
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
