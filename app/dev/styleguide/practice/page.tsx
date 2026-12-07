import type { Metadata } from "next";
import { Suspense } from "react";
import { PracticeDemo } from "./PracticeDemo";

export const metadata: Metadata = { title: "Practice step mockup: StatCast styleguide" };

// Onboarding's practice step (Jed, Dec 6): before the first roster, say three
// names from a made-up board and watch their tiles open. ?state=start
// (default: the mic screen over it), one (one name said) or done.
export default function PracticeMockupPage() {
  return (
    <Suspense fallback={null}>
      <PracticeDemo />
    </Suspense>
  );
}
