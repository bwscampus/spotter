"use client";

import { Button } from "@/components/ds/Button";
import { cn } from "@/lib/utils";

/**
 * What Start game asks when it isn't the game's day (Jed, Dec 30): "This game
 * is Tuesday. Start it now?" A live game can't go back to scheduled, so one
 * stray press shouldn't be enough. The status region is always there, so a
 * screen reader hears the question when it appears.
 */
export function StartQuestion({
  question,
  onYes,
  onNo,
  working = false,
  className,
}: {
  /** Null when there's nothing to ask. */
  question: string | null;
  onYes: () => void;
  onNo: () => void;
  working?: boolean;
  className?: string;
}) {
  return (
    <div role="status">
      {question ? (
        <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-2", className)}>
          <p>{question}</p>
          <Button className="min-h-11 px-5" working={working} onClick={onYes}>
            Start it now
          </Button>
          <Button variant="quiet" className="min-h-11" disabled={working} onClick={onNo}>
            Not now
          </Button>
        </div>
      ) : null}
    </div>
  );
}
