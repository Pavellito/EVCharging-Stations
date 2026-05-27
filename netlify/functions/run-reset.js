/**
 * run-reset — manual HTTP endpoint for testing the daily reset.
 * The scheduled daily-reset.js cannot be invoked via HTTP in production, so
 * the admin "Run daily reset now" button hits this instead.
 */
const { runReset } = require("./lib/resetCore");

exports.handler = async () => {
  try {
    const result = await runReset();
    return { statusCode: 200, body: JSON.stringify(result) };
  } catch (e) {
    console.error("run-reset error:", e);
    return { statusCode: 500, body: JSON.stringify({ error: e.message }) };
  }
};
