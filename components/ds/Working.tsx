"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { StillWorking } from "@/lib/waiting";
import { WorkingLine } from "./Spinner";

// =============================================================================
// Waiting (Jed, Dec 1): anything that takes a while shows a calm loading
// animation that keeps people on the page, never a frozen screen.
// - <Working>: a block for a real wait (reading a roster). A slow light moves
//   along a line; if it runs long, a line says what's still going on, in the
//   words of that wait (lib/waiting.ts).
// - <Spinner>: the slow ring a busy <Button working> shows beside its label.
// Both are plain CSS (app/globals.css) and hold still with reduced motion.
// =============================================================================

export function Working({ label, hint, still, className }: { label: ReactNode; hint?: ReactNode; still: StillWorking; className?: string }) {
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
