"use client";

import { useMemo } from "react";
import { LiveScreen } from "@/components/live/LiveScreen";
import { buildPracticeGame, PRACTICE_NAMES } from "@/lib/practice/practiceGame";
import { useLiveGate } from "./useLiveGate";

/**
 * Practice mode (docs/SPEC.md section 7): the real live board, mic, Deepgram
 * and matcher, on two made-up teams. Nothing is saved, counted or logged.
 */
export function PracticeGame({ hasApiKey, nextHref, nextLabel }: { hasApiKey: boolean; nextHref: string; nextLabel: string }) {
  const allowed = useLiveGate();
  // Built once and kept: the live screen needs the same game object on every render.
  const practice = useMemo(
    () => ({
      game: buildPracticeGame(),
      rail: {
        names: PRACTICE_NAMES,
        nextHref,
        nextLabel,
        tip: "Tip: Full screen (top right of the board) hides your tabs and address bar.",
      },
    }),
    [nextHref, nextLabel],
  );
  if (!allowed) return null;
  return <LiveScreen hasApiKey={hasApiKey} practice={practice} />;
}
