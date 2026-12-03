"use client";

import { useSearchParams } from "next/navigation";
import { BoardFrame } from "./board/BoardFrame";
import { BoxBoard } from "./board/BoxBoard";
import { CardGrid } from "./board/CardGrid";
import { AWAY, HOME, OPEN_TILES, TRANSCRIPT } from "./board/mockBoard";
import { NumberRows } from "./board/NumberRows";

// Nothing here is real: no mic, no matching, no saving. The buttons and boxes
// only show where things go.

export function LiveBoardDemo() {
  const params = useSearchParams();
  const layout = params.get("layout") ?? "a";
  const state = params.get("state") === "open" ? "open" : "rest";
  const open = state === "open" ? OPEN_TILES : [];
  const teams = [HOME, AWAY];
  const Layout = layout === "b" ? CardGrid : layout === "c" ? NumberRows : BoxBoard;

  return (
    <BoardFrame away={AWAY} home={HOME} transcript={TRANSCRIPT[state]}>
      <Layout teams={teams} open={open} />
    </BoardFrame>
  );
}
