// Lightweight haptic feedback wrapper around navigator.vibrate.
// Silently no-ops on iOS Safari (no vibrate support) and when the user has
// disabled haptics via localStorage.haptics === "false".

const isEnabled = () => {
  try { return localStorage.getItem("haptics") !== "false"; } catch { return true; }
};

const fire = (pattern) => {
  if (!isEnabled()) return;
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try { navigator.vibrate(pattern); } catch {}
};

export const haptic = {
  tap:     () => fire(10),
  success: () => fire([10, 40, 10]),
  warning: () => fire([20, 60, 20]),
  error:   () => fire([40, 30, 40, 30, 40]),
  setEnabled: (on) => { try { localStorage.setItem("haptics", on ? "true" : "false"); } catch {} },
  isEnabled,
};
