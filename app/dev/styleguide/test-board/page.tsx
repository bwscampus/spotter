import type { Metadata } from "next";
import { Suspense } from "react";
import { TestBoardDemo } from "./TestBoardDemo";

export const metadata: Metadata = { title: "Test board mockup: StatCast styleguide" };

// The Test board with the made-up practice teams (Jed, Dec 6): the game's real
// board with the mic, nothing counted. ?day=before (default) or ?day=game,
// which adds Start game.
export default function TestBoardMockupPage() {
  return (
    <Suspense fallback={null}>
      <TestBoardDemo />
    </Suspense>
  );
}
