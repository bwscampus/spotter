"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { WorkingLine } from "./Spinner";

// =============================================================================
// Waiting (Jed, Dec 1): anything that takes a while shows a calm loading
// animation that keeps people on the page, never a frozen screen.
// - <Working>: a block for a real wait (reading a roster). A slow light moves
//   along a line; if it runs long, a line says it's still going and is fine.
// - <Spinner>: the slow ring a busy <Button working> shows beside its label.
// Both are plain CSS (app/globals.css) and hold still with reduced motion.
// =============================================================================

/** What the waiting line says as time goes on: [after ms, words]. The first one that has passed wins. */
export type StillWorking = readonly (readonly [number, string])[];

export const STILL_WORKING: StillWorking = [
  [20_000, "Almost there. Big files take the longest."],
  [8_000, "Still working. This can take up to a minute, so keep this page open."],
];

export function Working({ label, hint, still = STILL_WORKING, className }: { label: ReactNode; hint?: ReactNode; still?: StillWorking; className?: string }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setElapsed(Date.now() - started), 1000);
    return () => clearInterval(timer);
  }, []);
  const later = still.find(([after]) => elapsed >= after)?.[1];

  return (
    <div role="status" aria-live="polite" className={cn("w-full max-w-[440px]", className)}>
      <p className="text-title">{label}</p>
      <p className="mt-2 min-h-[1.6em] text-slate">{later ?? hint}</p>
      <WorkingLine className="mt-6" />
    </div>
  );
}
