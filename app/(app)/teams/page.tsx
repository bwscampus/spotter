import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Teams } from "@/components/teams/Teams";
import { getViewer } from "@/lib/server/auth";
import { listTeams } from "@/lib/server/repo/teams";
import { drawnAt } from "@/lib/teams";

export const metadata: Metadata = { title: "Teams" };

async function TeamsForViewer() {
  await connection();
  const viewer = await getViewer();
  // proxy.ts sends a signed-out visitor to sign-in first, so this is only a backstop.
  if (!viewer.user) return null;
  const teams = await listTeams(viewer.user.id);
  return <Teams teams={teams} now={drawnAt()} />;
}

/** The Teams tab (SPEC, Home Screen, "Teams"). */
export default function TeamsPage() {
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-section">
      <Suspense fallback={<h1 className="text-hero font-light">Teams</h1>}>
        <TeamsForViewer />
      </Suspense>
    </main>
  );
}
