import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveBoardDemo } from "./LiveBoardDemo";

export const metadata: Metadata = { title: "Live board mockups: StatCast styleguide" };

// Three live-board layouts with the made-up practice teams (Phase 5 mockups).
// ?layout=a|b|c picks the layout, ?state=rest|open shows it resting or with two tiles open.
export default function LiveBoardMockupPage() {
  return (
    <Suspense fallback={null}>
      <LiveBoardDemo />
    </Suspense>
  );
}
