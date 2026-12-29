import type { Metadata } from "next";
import { Suspense } from "react";
import { StorylinesDemo } from "./StorylinesDemo";

export const metadata: Metadata = { title: "Storylines: StatCast styleguide" };

// Storylines (Phase 5, Jed, Dec 4) with made-up teams: Create Game's section,
// and the live screen's storyline boards. ?view=setup|live, &state= (see StorylinesDemo).
export default function StorylinesMockupPage() {
  return (
    <Suspense fallback={null}>
      <StorylinesDemo />
    </Suspense>
  );
}
