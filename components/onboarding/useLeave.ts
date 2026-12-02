"use client";

import { useAnimate, useReducedMotion } from "motion/react";
import { leaveTo, transitions } from "@/lib/motion/presets";

/**
 * The end of onboarding: the screen slides a little left as it fades, then
 * `leave` resolves and the page moves on. With reduced motion it only fades.
 * The screen stays faded until the next page draws, so nothing flashes back.
 */
export function useLeave<T extends HTMLElement = HTMLDivElement>() {
  const [scope, animate] = useAnimate<T>();
  const reduce = useReducedMotion();

  async function leave() {
    if (!scope.current) return;
    try {
      await animate(scope.current, reduce ? { opacity: 0 } : leaveTo, transitions.standard);
    } catch {
      // An animation that can't run never holds the page back.
    }
  }

  return [scope, leave] as const;
}
