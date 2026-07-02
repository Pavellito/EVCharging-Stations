// POST /.netlify/functions/send-teams — proxies Teams webhook to avoid browser CORS block
exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  const webhookUrl = process.env.VITE_TEAMS_WEBHOOK_URL;
  if (!webhookUrl) {
    return { statusCode: 500, body: "VITE_TEAMS_WEBHOOK_URL not configured" };
  }

  try {
    const body = event.body;
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body,
    });

    const text = await res.text();
    return { statusCode: res.status, body: text };
  } catch (err) {
    console.error("Teams proxy error:", err);
    return { statusCode: 500, body: err.message || "error" };
  }
};
