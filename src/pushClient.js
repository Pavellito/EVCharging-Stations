import { getMessaging, getToken, onMessage } from "firebase/messaging";
import { app, db } from "./firebase"; // db is optional if you want to save token
import { doc, setDoc, updateDoc, arrayUnion } from "firebase/firestore";

const VAPID_PUBLIC_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY;

// flip to true only while debugging
const SHOW_TOKEN_OVERLAY = false;

function maybeShowOverlay(token) {
  if (!SHOW_TOKEN_OVERLAY) return;
  const el = document.createElement("div");
  el.id = "fcm-token-overlay";
  el.textContent = `🔑 Token: ${token}`;
  el.style.cssText =
    "position:fixed;bottom:10px;left:10px;background:#fff;padding:10px;max-width:420px;overflow-wrap:anywhere;box-shadow:0 2px 8px rgba(0,0,0,.15);z-index:9999;font:12px/1.3 system-ui";
  document.body.appendChild(el);
}

async function registerSW() {
  // Reuse existing registration if present to avoid “app/duplicate-app”/SW errors
  const existing = await navigator.serviceWorker.getRegistration("/firebase-messaging-sw.js");
  if (existing) return existing;
  return navigator.serviceWorker.register("/firebase-messaging-sw.js", { scope: "/" });
}

async function saveTokenToFirestore(token) {
  try {
    const userId = JSON.parse(localStorage.getItem("userCredentials") || "{}")?.name || "anonymous";
    const ref = doc(db, "pushTokens", userId);
    // arrayUnion adds token without duplicates — preserves tokens from ALL devices (iPhone + desktop)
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
    if (!("Notification" in window)) {
      console.warn("Notifications API not supported in this browser.");
      return null;
    }

    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      console.warn("Notifications denied by user");
      return null;
    }

    const swReg = await registerSW();
    const messaging = getMessaging(app);

    const token = await getToken(messaging, {
      vapidKey: VAPID_PUBLIC_KEY,
      serviceWorkerRegistration: swReg,
    });

    if (!token) {
      console.warn("FCM returned no token (user blocked? insecure origin?)");
      return null;
    }

    localStorage.setItem("fcmToken", token);
    await saveTokenToFirestore(token);

    console.log("🔑 FCM token acquired");
    maybeShowOverlay(token);
    return token;
  } catch (err) {
    console.error("🔥 Error getting FCM token:", err);
    return null;
  }
}

import { toast } from 'sonner';

// Foreground messages — wrapped in try/catch so mobile browsers that don't
// support Push API don't crash the entire app with a blank white page
try {
  if ("serviceWorker" in navigator && "PushManager" in window) {
    onMessage(getMessaging(app), (payload) => {
      console.log("🔔 Foreground push:", payload);
      const { title, body } = payload.notification || {};
      if (title) toast.info(`${title}: ${body}`);
    });
  }
} catch (e) {
  console.warn("Push messaging not available in this browser:", e.message);
}
