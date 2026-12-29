import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { drawnAt } from "@/lib/teams";
import { TeamsDemo } from "./TeamsDemo";

export const metadata: Metadata = { title: "Sample Teams: StatCast styleguide" };

async function Demo() {
  await connection();
  return <TeamsDemo now={drawnAt()} />;
}

// The Teams tab with made-up teams. ?state=empty shows it before any team.
export default function SampleTeamsPage() {
  return (
    <Suspense fallback={null}>
      <Demo />
    </Suspense>
  );
}
