import type { Metadata } from "next";
import { Suspense } from "react";
import { PrepDemo } from "./PrepDemo";

export const metadata: Metadata = { title: "Prep board: StatCast styleguide" };

// Jed, Dec 22: one board per sport, in Boxes or Rows. The real live screen with made-up teams.
export default function PrepBoardMockupPage() {
  return (
    <Suspense fallback={null}>
      <PrepDemo />
    </Suspense>
  );
}
