import React, { useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";

const COLORS = ["#22c55e", "#3b82f6", "#f59e0b", "#ec4899", "#a855f7", "#06b6d4"];

const rand = (min, max) => min + Math.random() * (max - min);

export const Confetti = ({ active, count = 60, duration = 1.8, onDone }) => {
  // Memoize the particle field so re-renders during the burst don't reshuffle it
  const particles = useMemo(() => {
    if (!active) return [];
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      left: rand(-10, 110),       // % of viewport width
      rotate: rand(-180, 180),
      delay: rand(0, 0.25),
      drift: rand(-80, 80),
      size: rand(6, 12),
      color: COLORS[Math.floor(rand(0, COLORS.length))],
    }));
  }, [active, count]);

  return (
    <AnimatePresence onExitComplete={onDone}>
      {active && (
        <div className="fixed inset-0 z-[70] pointer-events-none overflow-hidden">
          {particles.map((p) => (
            <motion.span
              key={p.id}
              initial={{ y: -20, x: 0, rotate: p.rotate, opacity: 1 }}
              animate={{ y: "110vh", x: p.drift, rotate: p.rotate + 540, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration, delay: p.delay, ease: "easeOut" }}
              style={{
                position: "absolute",
                top: 0,
                left: `${p.left}%`,
                width: p.size,
                height: p.size * 0.5,
                backgroundColor: p.color,
                borderRadius: 1,
              }}
            />
          ))}
        </div>
      )}
    </AnimatePresence>
  );
};
