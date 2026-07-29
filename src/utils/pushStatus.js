/**
 * Why a given user has no push token.
 *
 * The admin panel could previously only say "no push", which lumps together
 * four situations that need four different conversations:
 *
 *   never-asked       they have not opened it on a phone, or never pressed enable
 *   denied            blocked in the browser — a button cannot fix this, only
 *                     the site settings can
 *   ios-not-installed iOS only delivers web push to a PWA added to the Home
 *                     Screen; in a normal Safari tab it can never work
 *   unsupported       browser has no Push API at all
 *   granted           working
 */
export const PUSH_STATUS = {
  GRANTED:           "granted",
  DENIED:            "denied",
  NEVER_ASKED:       "never-asked",
  IOS_NOT_INSTALLED: "ios-not-installed",
  UNSUPPORTED:       "unsupported",
};

export const isIOS = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  // iPadOS 13+ reports as Mac; the touch points check disambiguates.
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;

/**
 * Diagnose without side effects — never triggers a permission prompt.
 * `supported` comes from firebase/messaging isSupported(), passed in so this
 * stays synchronous and testable.
 */
export const diagnosePush = (supported) => {
  if (isIOS() && !isStandalone()) return PUSH_STATUS.IOS_NOT_INSTALLED;
  if (!supported) return PUSH_STATUS.UNSUPPORTED;
  if (!("Notification" in window)) return PUSH_STATUS.UNSUPPORTED;

  switch (Notification.permission) {
    case "granted": return PUSH_STATUS.GRANTED;
    case "denied":  return PUSH_STATUS.DENIED;
    default:        return PUSH_STATUS.NEVER_ASKED;
  }
};

/** True when pressing a button can still produce a prompt. */
export const canPrompt = (status) => status === PUSH_STATUS.NEVER_ASKED;
