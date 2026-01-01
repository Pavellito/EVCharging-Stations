/* firebase-messaging-sw.js (root) */
importScripts("https://www.gstatic.com/firebasejs/9.22.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/9.22.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyAQSexhm3VndneQWz-ri5PEB3q_5rUJqK8",
  authDomain: "ev-charging-database.firebaseapp.com",
  projectId: "ev-charging-database",
  storageBucket: "ev-charging-database.appspot.com",
  messagingSenderId: "477343703649",
  appId: "1:477343703649:web:1b16939823b701ab068020",
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  // FCM v1 webpush puts notification under payload.notification
  const title = payload.notification?.title || "EV Charging";
  const body  = payload.notification?.body  || "You have an update.";
  const link  = payload.fcmOptions?.link || payload.data?.clickUrl;

  self.registration.showNotification(title, {
    body,
    icon: "/favicon.ico",
    data: { link },
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const link = event.notification?.data?.link || "https://ev-charging-application.netlify.app/";
  event.waitUntil(clients.openWindow(link));
});
