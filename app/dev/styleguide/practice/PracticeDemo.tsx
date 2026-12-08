"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ds/Button";
import { TranscriptBar } from "@/components/live/Frame";
import { MicGatePanel } from "@/components/live/MicGate";
import { createBoardWriter } from "@/components/live/boardWriter";
import { BOARDS } from "@/components/live/layouts";
import { layoutId } from "@/lib/live/layouts";
import { PRACTICE_STEP, practicePlayerId } from "@/lib/practice/liveTeams";
import { PracticeBar } from "@/components/onboarding/PracticeBar";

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
      <PracticeBar said={said} goal={GOAL}>
        {done ? <Button>Continue</Button> : <Button variant="quiet">Skip</Button>}
      </PracticeBar>
      <main ref={main} className="min-h-0 min-w-0 p-2" aria-label="Practice board">
        <Board away={PRACTICE_STEP.board.away} home={PRACTICE_STEP.board.home} />
      </main>
      <TranscriptBar error={null} micOn={!gate} />
      {gate ? (
        <MicGatePanel state="ask" browser="chrome" onTurnOn={() => setGate(false)} onTryAgain={() => setGate(false)} onClose={() => setGate(false)} />
      ) : null}
    </div>
  );
}
