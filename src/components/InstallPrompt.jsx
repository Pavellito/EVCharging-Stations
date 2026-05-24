import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

const STORAGE_KEY = "installPromptDismissedAt";
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;

const isIos = () => {
  const ua = window.navigator.userAgent;
  return /iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
};

export const InstallPrompt = () => {
  const [deferred, setDeferred] = useState(null); // BeforeInstallPromptEvent
  const [open, setOpen]         = useState(false);
  const [showIosTip, setShowIosTip] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;

    const dismissedAt = Number(localStorage.getItem(STORAGE_KEY)) || 0;
    if (Date.now() - dismissedAt < COOLDOWN_MS) return;

    // iOS path — no beforeinstallprompt event, show manual instructions
    if (isIos()) {
      const t = setTimeout(() => setOpen(true), 4000);
      return () => clearTimeout(t);
    }

    // Android/desktop Chrome
    const onPrompt = (e) => {
      e.preventDefault();
      setDeferred(e);
      setOpen(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const dismiss = () => {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
    setOpen(false);
    setShowIosTip(false);
  };

  const install = async () => {
    if (deferred) {
      deferred.prompt();
      try { await deferred.userChoice; } catch {}
      setDeferred(null);
      dismiss();
    } else if (isIos()) {
      setShowIosTip(true);
    }
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ y: 100, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 100, opacity: 0 }}
        className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-sm z-50"
      >
        <div className="bg-slate-900 border border-white/10 rounded-2xl shadow-2xl p-4 text-white">
          {showIosTip ? (
            <>
              <div className="flex justify-between items-start mb-2">
                <h3 className="font-bold">Install on iPhone</h3>
                <button onClick={dismiss} className="text-slate-400 hover:text-white text-xs">✕</button>
              </div>
              <ol className="text-xs text-slate-300 space-y-2 mb-3 list-decimal pl-4">
                <li>Tap the <span className="font-bold">Share</span> button at the bottom of Safari.</li>
                <li>Scroll down and tap <span className="font-bold">Add to Home Screen</span>.</li>
                <li>Tap <span className="font-bold">Add</span> in the top-right.</li>
              </ol>
              <button onClick={dismiss} className="w-full py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-sm font-bold">
                Got it
              </button>
            </>
          ) : (
            <>
              <div className="flex justify-between items-start mb-1">
                <h3 className="font-bold">Install EV Charging</h3>
                <button onClick={dismiss} className="text-slate-400 hover:text-white text-xs">✕</button>
              </div>
              <p className="text-xs text-slate-300 mb-3">
                Add it to your home screen for faster access and reliable push notifications.
              </p>
              <div className="flex gap-2">
                <button onClick={dismiss} className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-sm font-medium text-slate-300">
                  Not now
                </button>
                <button onClick={install} className="flex-1 py-2 bg-gradient-to-r from-blue-600 to-emerald-600 hover:from-blue-500 hover:to-emerald-500 rounded-lg text-sm font-bold">
                  {isIos() ? "How?" : "Install"}
                </button>
              </div>
            </>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
};
