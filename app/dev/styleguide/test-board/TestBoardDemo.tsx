"use client";

import { useSearchParams } from "next/navigation";
import { buttonClass } from "@/components/ds/Button";
import { practicePlayerId } from "@/lib/practice/liveTeams";
import { MockLive } from "./MockLive";

export const TEST_TAG = "Test board: nothing is counted";

export function TestBoardDemo() {
  const gameDay = useSearchParams().get("day") === "game";
  return (
    <MockLive
      micOn
      note={TEST_TAG}
      endLabel="Done testing"
      heard={{ line: "and Pruitt pulls up from the wing", name: "Pruitt" }}
      open={practicePlayerId("falcons", "0")}
      before={gameDay ? <button className={buttonClass("primary", "min-h-10 px-4 whitespace-nowrap")}>Start game</button> : null}
    />
  );
}
