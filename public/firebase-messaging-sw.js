importScripts("https://www.gstatic.com/firebasejs/9.22.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/9.22.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyAQSexhm3VndneQWz-ri5PEB3q_5rUJqK8",
  authDomain: "ev-charging-database.firebaseapp.com",
  projectId: "ev-charging-database",
  storageBucket: "ev-charging-database.appspot.com",
  messagingSenderId: "477343703649",
  appId: "1:477343703649:web:1b16939823b701ab068020"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log("📦 [firebase-messaging-sw.js] Received background message", payload);

  const notificationTitle = payload.notification.title || "🔔 EV Charging Reminder";
  const notificationOptions = {
    body: payload.notification.body || "You have an update regarding your charging station.",
    icon: "/favicon.ico",
    sound: "/sounds/release-reminder-friendly.mp3"
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
