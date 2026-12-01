"use client";

import { useEffect, useState, type ReactNode } from "react";

/** How long a page may load before a skeleton appears (docs/DESIGN_HANDOFF.md). */
export const SKELETON_DELAY_MS = 300;

/**
 * Shows its children only after a short wait. Put a skeleton inside: if the
 * data arrives sooner than 300 ms, the skeleton never flashes on screen.
 */
export function Delayed({ ms = SKELETON_DELAY_MS, children }: { ms?: number; children: ReactNode }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setShow(true), ms);
    return () => window.clearTimeout(timer);
  }, [ms]);

  return show ? <>{children}</> : null;
}
