import type { Metadata } from "next";
import { Suspense } from "react";
import { GamesDemo } from "./GamesDemo";

export const metadata: Metadata = { title: "Sample Games: StatCast styleguide" };

// The Games tab (still a placeholder) as Schedule game lands on it: ?scheduled=<ISO time>.
export default function SampleGamesPage() {
  return (
    <Suspense fallback={null}>
      <GamesDemo />
    </Suspense>
  );
}
