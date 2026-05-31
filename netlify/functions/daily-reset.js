/**
 * daily-reset — plain HTTP function.
 * Triggered on schedule by the GitHub Actions workflow (.github/workflows/cron.yml)
 * which POSTs to this endpoint at 15:00 UTC (18:00 Israel time). Also callable
 * by the admin "Run reset now" button for manual testing.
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
