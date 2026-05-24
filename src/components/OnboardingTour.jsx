import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useI18n } from "../i18n";
import { haptic } from "../utils/haptics";

const STORAGE_KEY = "onboardingCompletedAt";

export const OnboardingTour = ({ enabled }) => {
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    if (localStorage.getItem(STORAGE_KEY)) return;
    const id = setTimeout(() => setOpen(true), 600);
    return () => clearTimeout(id);
  }, [enabled]);

  const steps = [
    { icon: "⚡", title: t("tour.step1.title"), body: t("tour.step1.body") },
    { icon: "🔔", title: t("tour.step2.title"), body: t("tour.step2.body") },
    { icon: "👤", title: t("tour.step3.title"), body: t("tour.step3.body") },
  ];

  const finish = () => {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
    haptic.success();
    setOpen(false);
  };

  const next = () => {
    if (step < steps.length - 1) { haptic.tap(); setStep(step + 1); }
    else finish();
  };

  if (!open) return null;
  const cur = steps[step];
  const isLast = step === steps.length - 1;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
        <motion.div
          initial={{ opacity: 0, y: 80 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 80 }}
          transition={{ type: "spring", damping: 24, stiffness: 280 }}
          className="w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden"
        >
          <div className="px-6 pt-6 pb-4">
            <div className="text-5xl mb-3 text-center">{cur.icon}</div>
            <h2 className="text-xl font-bold text-slate-800 text-center mb-2">{cur.title}</h2>
            <p className="text-sm text-slate-500 text-center leading-relaxed">{cur.body}</p>
          </div>

          {/* Progress dots */}
          <div className="flex justify-center gap-1.5 pb-4">
            {steps.map((_, i) => (
              <span
                key={i}
                className={`w-1.5 h-1.5 rounded-full transition-all ${i === step ? "w-6 bg-blue-600" : "bg-slate-300"}`}
              />
            ))}
          </div>

          <div className="px-5 pb-5 flex gap-3">
            <button
              onClick={finish}
              className="flex-1 py-3 text-slate-500 hover:bg-slate-50 rounded-2xl font-medium text-sm transition-colors"
            >
              {t("tour.skip")}
            </button>
            <button
              onClick={next}
              className="flex-1 py-3 bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white rounded-2xl font-bold text-sm shadow-lg shadow-blue-500/30 transition-all"
            >
              {isLast ? t("tour.done") : t("tour.next")}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
