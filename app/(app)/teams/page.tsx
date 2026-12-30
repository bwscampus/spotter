import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Teams } from "@/components/teams/Teams";
import { getViewer } from "@/lib/server/auth";
import { listTeams } from "@/lib/server/repo/teams";
import { drawnAt } from "@/lib/teams";

export const metadata: Metadata = { title: "Teams" };

async function TeamsForViewer({ searchParams }: { searchParams: PageProps<"/teams">["searchParams"] }) {
  await connection();
  const viewer = await getViewer();
  // proxy.ts sends a signed-out visitor to sign-in first, so this is only a backstop.
  if (!viewer.user) return null;
  const [teams, params] = await Promise.all([listTeams(viewer.user.id), searchParams]);
  // ?create=team: Home's "Add a team", with the drop box open.
  return <Teams teams={teams} now={drawnAt()} adding={params.create === "team"} />;
}

/** The Teams tab (SPEC, Home Screen, "Teams"). */
export default function TeamsPage({ searchParams }: PageProps<"/teams">) {
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      <Suspense fallback={<h1 className="text-hero font-light">Teams</h1>}>
        <TeamsForViewer searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
