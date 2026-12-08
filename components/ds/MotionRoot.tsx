"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { transitions } from "@/lib/motion/presets";

/** Wraps a screen that uses Motion: honours reduced motion and sets the default timing. Never around the live board. */
export function MotionRoot({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={transitions.standard}>
      {children}
    </MotionConfig>
  );
}
