import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { drawnAt } from "@/lib/teams";
import { GamesDemo } from "./GamesDemo";

export const metadata: Metadata = { title: "Sample Games: StatCast styleguide" };

async function Demo() {
  await connection();
  return <GamesDemo now={drawnAt()} />;
}

// The Games tab with made-up games. ?state=empty shows it with none; ?scheduled=<ISO time> shows Schedule's brief line.
export default function SampleGamesPage() {
  return (
    <Suspense fallback={null}>
      <Demo />
    </Suspense>
  );
}
