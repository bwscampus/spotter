import type { Metadata } from "next";
import { Suspense } from "react";
import { TeamStorylines } from "./TeamStorylines";

export const metadata: Metadata = { title: "Team storylines: StatCast styleguide" };

// Mockups for Jed (Dec 27): five places for a storyline board of each team's own on the built-in board.
export default function TeamStorylinesPage() {
  return (
    <Suspense fallback={null}>
      <TeamStorylines />
    </Suspense>
  );
}
