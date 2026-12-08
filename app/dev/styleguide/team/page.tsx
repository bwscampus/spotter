import type { Metadata } from "next";
import { Suspense } from "react";
import { TeamDemo } from "./TeamDemo";

export const metadata: Metadata = { title: "Sample team page: StatCast styleguide" };

// A team's page with made-up players. ?state=reading|ask|notes opens on that view.
export default function SampleTeamPage() {
  return (
    <Suspense fallback={null}>
      <TeamDemo />
    </Suspense>
  );
}
