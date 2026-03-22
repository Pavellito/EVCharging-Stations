import { getMessaging, getToken, onMessage, isSupported } from "firebase/messaging";
import { app, db } from "./firebase";
import { doc, updateDoc, setDoc, arrayUnion } from "firebase/firestore";
import { toast } from 'sonner';

const VAPID_PUBLIC_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY;

async function registerSW() {
  const existing = await navigator.serviceWorker.getRegistration("/firebase-messaging-sw.js");
  if (existing) return existing;
  return navigator.serviceWorker.register("/firebase-messaging-sw.js", { scope: "/" });
}

async function saveTokenToFirestore(token) {
  try {
    const userId = JSON.parse(localStorage.getItem("userCredentials") || "{}")?.name || "anonymous";
    const ref = doc(db, "pushTokens", userId);
    try {
      await updateDoc(ref, { token, tokens: arrayUnion(token), updatedAt: Date.now() });
    } catch {
      await setDoc(ref, { token, tokens: [token], updatedAt: Date.now() });
    }
  } catch (e) {
    console.warn("Skipped saving token to Firestore:", e);
  }
}

export async function initPush() {
  try {
    const supported = await isSupported();
    if (!supported) {
      console.warn("Firebase Messaging not supported in this browser.");
      return null;
    }
    if (!("Notification" in window)) {
      console.warn("Notifications API not supported in this browser.");
      return null;
    }

    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      console.warn("Notifications denied by user");
      return null;
    }

    if (!("serviceWorker" in navigator)) {
      console.warn("Service workers not supported.");
      return null;
    }

    const swReg = await registerSW();
    const messaging = getMessaging(app);

    const token = await getToken(messaging, {
      vapidKey: VAPID_PUBLIC_KEY,
      serviceWorkerRegistration: swReg,
    });

    if (!token) {
      console.warn("FCM returned no token");
      return null;
    }

    localStorage.setItem("fcmToken", token);
    await saveTokenToFirestore(token);
    console.log("🔑 FCM token acquired");
    return token;
  } catch (err) {
    console.error("🔥 Error getting FCM token:", err);
    return null;
  }
}

// Set up foreground message handler only if messaging is supported
isSupported().then((supported) => {
  if (!supported) return;
  try {
    onMessage(getMessaging(app), (payload) => {
      console.log("🔔 Foreground push:", payload);
      const { title, body } = payload.notification || {};
      if (title) toast.info(`${title}: ${body}`);
    });
  } catch (e) {
    console.warn("onMessage setup failed:", e.message);
  }
}).catch(() => {});
