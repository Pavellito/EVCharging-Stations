// POST /.netlify/functions/send-teams-dm
// Sends a personal Teams DM via Power Automate HTTP trigger.
// Required env var: TEAMS_DM_WEBHOOK_URL (your Power Automate flow HTTP trigger URL)

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  const webhookUrl = process.env.TEAMS_DM_WEBHOOK_URL;
  if (!webhookUrl) {
    console.warn("TEAMS_DM_WEBHOOK_URL not configured — skipping DM");
    return { statusCode: 200, body: JSON.stringify({ skipped: true }) };
  }

  try {
    const { email, title, message } = JSON.parse(event.body || "{}");
    if (!email || !message) {
      return { statusCode: 400, body: "email and message required" };
    }

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ email, title: title || "EV Charging", message }),
    });

    const text = await res.text();
    return { statusCode: res.status, body: text };
  } catch (err) {
    console.error("send-teams-dm error:", err);
    return { statusCode: 500, body: err.message || "error" };
  }
};
