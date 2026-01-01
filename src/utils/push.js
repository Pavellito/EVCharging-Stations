export const sendPush = async ({ token, topic, title, body }) => {
    try {
        const res = await fetch("/.netlify/functions/send-push", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token, topic, title, body }),
        });
        if (!res.ok) {
            console.error("Failed to send push:", await res.text());
        }
    } catch (e) {
        console.error("Error sending push:", e);
    }
};
