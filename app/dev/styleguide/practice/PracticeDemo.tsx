"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ds/Button";
import { TranscriptBar } from "@/components/live/Frame";
import { MicGatePanel } from "@/components/live/MicGate";
import { createBoardWriter } from "@/components/live/boardWriter";
import { BOARDS } from "@/components/live/layouts";
import { layoutId } from "@/lib/live/layouts";
import { PRACTICE_BOARD, practicePlayerId } from "@/lib/practice/liveTeams";
import { StepLine } from "@/components/onboarding/StepLine";
import { cn } from "@/lib/utils";

// Fake: nothing is heard or saved. A click on a tile counts as a name said.

const { Board, arrange } = BOARDS[layoutId("basketball", "a")];
const GOAL = 3;
const SAID = [practicePlayerId("falcons", "0"), practicePlayerId("comets", "3"), practicePlayerId("comets", "13")];

export function PracticeDemo() {
  const state = useSearchParams().get("state");
  const start = state === "done" ? GOAL : state === "one" ? 1 : 0;
  const [said, setSaid] = useState(start);
  const [gate, setGate] = useState(state !== "one" && state !== "done");
  const main = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const root = main.current;
    if (!root) return;
    const seen = new Set<string>();
    const writer = createBoardWriter(root, {
      arrange,
      onOpenChange: (ids) => {
        for (const id of ids) seen.add(id);
        setSaid(seen.size);
      },
    });
    for (const id of SAID.slice(0, start)) writer.openPlayer(id);
    return () => writer.destroy();
  }, [start]);
  const done = said >= GOAL;

  return (
    <div data-live-board className="relative grid h-dvh w-full grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-page text-ink">
      <header className="flex items-center gap-8 border-b border-rule bg-surface px-gutter py-4">
        <div className="min-w-0">
          <StepLine step="practice" />
          <h1 className="text-heading font-light">{done ? "That's how it works" : "Say three names"}</h1>
          <p className="mt-1 text-lead text-slate">
            {done
              ? "You say a name, the tile opens. Next, upload a roster to make your own board."
              : "In a game, saying a name opens that player’s tile. Try it on these made-up teams: say “Pruitt” or “Hargrove”."}
          </p>
        </div>
        <div className="ml-auto flex items-center gap-6">
          <div className="flex items-center gap-3" role="status" aria-label={`${Math.min(said, GOAL)} of ${GOAL} names`}>
            {Array.from({ length: GOAL }, (_, i) => (
              <span key={i} className={cn("size-5 rounded-full border-2", i < said ? "border-signal bg-signal" : "border-edge bg-surface")} aria-hidden />
            ))}
            <span className="text-lead whitespace-nowrap tabular-nums">
              {Math.min(said, GOAL)} of {GOAL}
            </span>
          </div>
          {done ? (
            <Button className="min-h-14 px-8 text-lead">Continue</Button>
          ) : (
            <Button variant="quiet" className="text-lead">
              Skip
            </Button>
          )}
        </div>
      </header>
      <main ref={main} className="min-h-0 min-w-0 p-2" aria-label="Practice board">
        <Board away={PRACTICE_BOARD.away} home={PRACTICE_BOARD.home} />
      </main>
      <TranscriptBar error={null} micOn={!gate} />
      {gate ? (
        <MicGatePanel state="ask" browser="chrome" onTurnOn={() => setGate(false)} onTryAgain={() => setGate(false)} onClose={() => setGate(false)} />
      ) : null}
    </div>
  );
}
