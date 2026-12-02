"use client";

import { useAnimate, useReducedMotion } from "motion/react";
import { leaveTo, transitions } from "@/lib/motion/presets";

/**
 * The end of onboarding: the screen slides a little left as it fades, then
 * `leave` resolves and the page moves on. With reduced motion it only fades.
 * The screen stays faded until the next page draws, so nothing flashes back.
 */
/** The longest the page waits for the exit: twice its 200 ms. */
const LEAVE_LIMIT_MS = 400;

export function useLeave<T extends HTMLElement = HTMLDivElement>() {
  const [scope, animate] = useAnimate<T>();
  const reduce = useReducedMotion();

  async function leave() {
    if (!scope.current) return;
    // An animation that can't run, or is paused in a hidden tab, never holds the page back for long.
    const giveUp = new Promise((resolve) => setTimeout(resolve, LEAVE_LIMIT_MS));
    try {
      await Promise.race([animate(scope.current, reduce ? { opacity: 0 } : leaveTo, transitions.standard), giveUp]);
    } catch {
      // Moving on anyway.
    }
  }

  return [scope, leave] as const;
}
