/**
 * run-digest — manual HTTP endpoint for testing the morning digest.
 * The scheduled morning-digest.js cannot be invoked via HTTP in production
 * (Netlify returns 405 for schedule()-wrapped functions), so the admin
 * "Send digest now" button hits this instead.
 */
const { runDigest } = require("./lib/digestCore");

exports.handler = async () => {
  try {
    const result = await runDigest();
    return { statusCode: 200, body: JSON.stringify(result) };
  } catch (e) {
    console.error("run-digest error:", e);
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
