/* firebase-messaging-sw.js (root) */
importScripts("https://www.gstatic.com/firebasejs/9.22.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/9.22.0/firebase-messaging-compat.js");

// The %VITE_...% values are filled in at build time (see vite.config.js).
firebase.initializeApp({
  apiKey: "%VITE_FIREBASE_API_KEY%",
  authDomain: "%VITE_FIREBASE_AUTH_DOMAIN%",
  projectId: "%VITE_FIREBASE_PROJECT_ID%",
  storageBucket: "%VITE_FIREBASE_STORAGE_BUCKET%",
  messagingSenderId: "%VITE_FIREBASE_MESSAGING_SENDER_ID%",
  appId: "%VITE_FIREBASE_APP_ID%",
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
  const link = event.notification?.data?.link || self.location.origin;
  event.waitUntil(clients.openWindow(link));
});
