/**
 * morning-digest — plain HTTP function.
 * Triggered on schedule by the GitHub Actions workflow (.github/workflows/cron.yml)
 * which POSTs to this endpoint at 05:00 UTC (08:00 Israel time). Also callable
 * by the admin "Send digest now" button for manual testing.
 *
 * Netlify's own scheduled-function registration was unreliable for this site,
 * so GitHub Actions is the source of truth for the cron.
 */
const { runDigest } = require("./lib/digestCore");

exports.handler = async (event) => {
  try {
    const force = (event?.queryStringParameters?.force === "1");
    const result = await runDigest({ force });
    return { statusCode: 200, body: JSON.stringify(result) };
  } catch (e) {
    console.error("morning-digest error:", e);
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
