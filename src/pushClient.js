import { getMessaging, getToken, onMessage, isSupported } from "firebase/messaging";
import { app, db } from "./firebase";
import { doc, updateDoc, setDoc, arrayUnion } from "firebase/firestore";
import { toast } from 'sonner';
import { diagnosePush, canPrompt, PUSH_STATUS } from "./utils/pushStatus";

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

/**
 * Record why this user does or does not have push, so the admin panel can say
 * "blocked in browser" or "iPhone, app not installed" instead of just "no push".
 */
async function recordStatus(status) {
  try {
    const userId = JSON.parse(localStorage.getItem("userCredentials") || "{}")?.name;
    if (!userId) return;
    await setDoc(
      doc(db, "users", userId),
      { pushStatus: status, pushStatusAt: Date.now() },
      { merge: true }
    );
  } catch (e) {
    console.warn("Could not record push status:", e.message);
  }
}

/**
 * @param {{ interactive?: boolean }} opts
 *   interactive:true  — called from a click; may show the permission prompt.
 *   interactive:false — page load; refreshes the token only if permission was
 *                       already granted, and never prompts.
 *
 * Why the split: this used to call requestPermission() straight from a
 * useEffect on load. Firefox and Safari require a user gesture, so that could
 * never succeed there; and Chrome switches a site to quiet notification UI
 * after a couple of dismissals, permanently suppressing later prompts. The
 * auto-prompt was manufacturing the "no push" users it was meant to create.
 */
export async function initPush({ interactive = false } = {}) {
  try {
    const supported = await isSupported();

    // Diagnose first — this never prompts.
    const status = diagnosePush(supported);
    if (status !== PUSH_STATUS.GRANTED) {
      await recordStatus(status);
      if (!interactive || !canPrompt(status)) {
        // Blocked, unsupported, or iOS-in-a-tab: prompting is either
        // impossible or an instant silent rejection. Let the UI explain.
        return null;
      }
    }

    if (!supported || !("Notification" in window)) return null;

    const permission = Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();

    if (permission !== "granted") {
      await recordStatus(PUSH_STATUS.DENIED);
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
    await recordStatus(PUSH_STATUS.GRANTED);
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
