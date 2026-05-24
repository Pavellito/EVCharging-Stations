import { useEffect, useRef, useState } from "react";
import { haptic } from "../utils/haptics";

const THRESHOLD = 70;   // px the user must drag to trigger refresh
const MAX_PULL  = 120;  // px the indicator can travel

export const usePullToRefresh = (onRefresh) => {
  const startY     = useRef(null);
  const pulling    = useRef(false);
  const [distance, setDistance]   = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const onTouchStart = (e) => {
      // Only engage when scrolled to the very top
      if (window.scrollY > 0) return;
      startY.current = e.touches[0].clientY;
      pulling.current = false;
    };

    const onTouchMove = (e) => {
      if (startY.current == null || refreshing) return;
      const delta = e.touches[0].clientY - startY.current;
      if (delta <= 0) return;
      // Resist past the threshold so it doesn't feel infinite
      const resisted = delta < MAX_PULL ? delta : MAX_PULL + (delta - MAX_PULL) * 0.2;
      pulling.current = true;
      setDistance(resisted);
    };

    const onTouchEnd = async () => {
      if (!pulling.current) { startY.current = null; return; }
      const triggered = distance >= THRESHOLD;
      pulling.current = false;
      startY.current  = null;
      if (triggered) {
        haptic.success();
        setRefreshing(true);
        setDistance(THRESHOLD);
        try { await Promise.resolve(onRefresh?.()); } catch {}
        setTimeout(() => { setRefreshing(false); setDistance(0); }, 350);
      } else {
        setDistance(0);
      }
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove",  onTouchMove,  { passive: true });
    window.addEventListener("touchend",   onTouchEnd);
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove",  onTouchMove);
      window.removeEventListener("touchend",   onTouchEnd);
    };
  }, [distance, refreshing, onRefresh]);

  return { distance, refreshing, ready: distance >= THRESHOLD, threshold: THRESHOLD };
};
