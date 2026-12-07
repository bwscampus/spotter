import type { Metadata } from "next";
import { Suspense } from "react";
import { GamePlaceholder } from "@/components/games/GamePlaceholder";

export const metadata: Metadata = { title: "Test board" };

/** A scheduled game's Test board, a placeholder until its phase builds it (Jed, Dec 2). */
export default function TestBoardPage({ params }: PageProps<"/games/[id]/test-board">) {
  return (
    <Suspense fallback={null}>
      <GamePlaceholder title="Test board" params={params} event="test_board_opened" />
    </Suspense>
  );
}
