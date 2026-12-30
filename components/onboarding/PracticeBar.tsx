import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { StepLine } from "./StepLine";

/**
 * The practice step's top bar, on one line like the live board's, so the board
 * under it keeps the room a real one has (Jed, Dec 7: "It should always look
 * like one"). `children` are the buttons at the right end.
 */
export function PracticeBar({ said, goal, error = false, children }: { said: number; goal: number; error?: boolean; children: ReactNode }) {
  const count = Math.min(said, goal);
  const done = count >= goal;
  return (
    <header className="relative z-30 flex min-h-16 items-center gap-6 border-b border-rule bg-surface px-4">
      <div className="flex min-w-0 flex-1 items-baseline gap-4 [&>*:not(p)]:whitespace-nowrap">
        {error ? null : <StepLine step="practice" />}
        <h1 className="text-title font-medium">{done ? "That's how it works" : "Say three names"}</h1>
        {error ? (
          <p role="alert" className="min-w-0 text-body leading-tight text-danger">
            That didn&apos;t save. Check your connection and try again.
          </p>
        ) : (
          <p className="min-w-0 text-body leading-tight text-slate">{done ? "Next, your own roster." : "Try “Pruitt” or “Hargrove.” Their tiles open."}</p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-5">
        <div className="flex items-center gap-2" role="status" aria-label={`${count} of ${goal} names`}>
          {Array.from({ length: goal }, (_, i) => (
            <span key={i} className={cn("size-4 rounded-full border-2", i < count ? "border-signal bg-signal" : "border-edge bg-surface")} aria-hidden />
          ))}
          <span className="ml-1 text-body whitespace-nowrap tabular-nums">
            {count} of {goal}
          </span>
        </div>
        {children}
      </div>
    </header>
  );
}
