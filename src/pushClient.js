import { getMessaging, getToken, onMessage } from "firebase/messaging";
import { app, db } from "./firebase"; // db is optional if you want to save token
import { doc, setDoc } from "firebase/firestore"; // optional

// ⚠️ keep your own VAPID public key here:
const VAPID_PUBLIC_KEY =
  "BPMnmUPI3q7oMdhbhjfgVPy4GjvOBFjzdhf09wve1j48KGWkOOI1npWVi35ImzDtWFmQQpyqb8O9B9EH8K2sDVo";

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
    // OPTIONAL: store token by anonymous user or your signed-in user name/email
    const userId = JSON.parse(localStorage.getItem("userCredentials") || "{}")?.name || "anonymous";
    await setDoc(doc(db, "pushTokens", userId), { token, updatedAt: Date.now() }, { merge: true });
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

    // cache only if changed
    const prev = localStorage.getItem("fcmToken");
    if (prev !== token) {
      localStorage.setItem("fcmToken", token);
      await saveTokenToFirestore(token); // optional
    }

    console.log("🔑 FCM token acquired");
    maybeShowOverlay(token);
    return token;
  } catch (err) {
    console.error("🔥 Error getting FCM token:", err);
    return null;
  }
}

import { toast } from 'react-toastify';

// Foreground messages
onMessage(getMessaging(app), (payload) => {
  console.log("🔔 Foreground push:", payload);
  const { title, body } = payload.notification || {};
  if (title) {
    toast.info(`${title}: ${body}`, {
      position: "top-right",
      autoClose: 10000,
      hideProgressBar: false,
      closeOnClick: true,
      pauseOnHover: true,
      draggable: true,
    });
  }
});
