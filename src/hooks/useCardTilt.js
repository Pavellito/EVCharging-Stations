import { useRef, useCallback, useEffect, useState } from "react";

/**
 * useCardTilt — pointer-tracked 3D tilt for a card.
 *
 * Writes CSS custom properties on the element rather than driving React state,
 * so a pointermove does not re-render the card on every frame:
 *   --rx / --ry  rotation in degrees
 *   --mx / --my  pointer position as a %, used to place the specular highlight
 *
 * Disabled when the pointer is coarse (no hover to track on a phone, and
 * tilt-on-touch is a gimmick) or when the user asks for reduced motion.
 * In those cases depth still reads through shadow and scale — see
 * StationCard.css.
 */
const MAX_DEG = 11;

export const useCardTilt = () => {
  const ref = useRef(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const fine  = window.matchMedia("(hover: hover) and (pointer: fine)");
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync  = () => setEnabled(fine.matches && !still.matches);

    sync();
    fine.addEventListener("change", sync);
    still.addEventListener("change", sync);
    return () => {
      fine.removeEventListener("change", sync);
      still.removeEventListener("change", sync);
    };
  }, []);

  const onPointerMove = useCallback((e) => {
    const el = ref.current;
    if (!el || !enabled) return;

    const r  = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top)  / r.height;

    el.classList.add("is-tracking");
    el.style.setProperty("--ry", `${((px - 0.5) * MAX_DEG * 2).toFixed(2)}deg`);
    el.style.setProperty("--rx", `${((0.5 - py) * MAX_DEG * 2).toFixed(2)}deg`);
    el.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
  }, [enabled]);

  const onPointerLeave = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    // Drop the inline values so the CSS defaults ease it back to rest.
    el.classList.remove("is-tracking");
    el.style.removeProperty("--rx");
    el.style.removeProperty("--ry");
  }, []);

  return { ref, onPointerMove, onPointerLeave };
};
