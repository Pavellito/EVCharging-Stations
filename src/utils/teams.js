export const notifyTeams = async ({ stationId, status, user, duration, message }) => {
    try {
        const res = await fetch(
            "https://firestore-teams-notifier.onrender.com/notify",
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ stationId, status, user, duration, message }),
            }
        );
        if (!res.ok) console.error("❌ Teams notification failed:", await res.text());
    } catch (err) {
        console.error("❌ Error sending Teams notification:", err);
    }
};
