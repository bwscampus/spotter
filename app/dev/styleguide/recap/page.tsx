import type { Metadata } from "next";
import { Suspense } from "react";
import { RecapDemo } from "./RecapDemo";

export const metadata: Metadata = { title: "Sample post-game page: StatCast styleguide" };

// The Post-Game Screen with a made-up game (SPEC, Post-Game Screen; Jed, Dec 5).
// ?state=fix, fix-typed, new, empty, old or roster-changed shows its other looks.
export default function SampleRecapPage() {
  return (
    <Suspense fallback={null}>
      <RecapDemo />
    </Suspense>
  );
}
