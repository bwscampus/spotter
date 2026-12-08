import type { Transition, Variants } from "motion/react";

// =============================================================================
// Motion presets for small transitions on ordinary screens: a menu opening, a
// panel appearing, a confirmation. 150 to 250 ms, one easing curve. Motion
// answers something the person did; nothing moves on its own.
//
// NEVER on the live board (docs/TECH_RULES.md rule 2): tiles appear and expand
// instantly. test/motionBoundary.test.ts fails if a board or live file imports
// this module or "motion". Reduced motion is honoured by <MotionRoot>.
// =============================================================================

/** One easing for everything: quick out, soft landing. */
export const ease = [0.2, 0, 0, 1] as const;

export const transitions = {
  quick: { duration: 0.15, ease },
  standard: { duration: 0.2, ease },
  gentle: { duration: 0.25, ease },
} satisfies Record<string, Transition>;

/** Fade in and out. */
export const fade: Variants = {
  hidden: { opacity: 0 },
  shown: { opacity: 1, transition: transitions.standard },
  exit: { opacity: 0, transition: transitions.quick },
};

/** Rise 8px into place: panels and menus. */
export const rise: Variants = {
  hidden: { opacity: 0, y: 8 },
  shown: { opacity: 1, y: 0, transition: transitions.standard },
  exit: { opacity: 0, y: 4, transition: transitions.quick },
};

/** Grow from 98%: dialogs. */
export const settle: Variants = {
  hidden: { opacity: 0, scale: 0.98 },
  shown: { opacity: 1, scale: 1, transition: transitions.gentle },
  exit: { opacity: 0, scale: 0.99, transition: transitions.quick },
};

/** Where a finished screen goes: a short slide left as it fades. */
export const leaveTo = { opacity: 0, x: -16 } as const;

/** Leave to the left: the end of onboarding, once the last answer is saved (Jed, Dec 1). */
export const leave: Variants = {
  hidden: { opacity: 0 },
  shown: { opacity: 1, x: 0, transition: transitions.standard },
  exit: { ...leaveTo, transition: transitions.standard },
};

export const presets = { fade, rise, settle, leave };
export type PresetName = keyof typeof presets;
