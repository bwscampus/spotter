import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getViewer } from "@/lib/server/auth";
import { getTeam } from "@/lib/server/repo/teams";
import { teamDetail, teamName } from "@/lib/teams";

export const metadata: Metadata = { title: "Team" };

async function Team({ params }: { params: PageProps<"/teams/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const viewer = await getViewer();
  const team = viewer.user ? await getTeam(viewer.user.id, id) : null;
  // Another account's team, or one that's gone, is simply not found.
  if (!team) notFound();
  return (
    <>
      <h1 className="text-hero font-light">{teamName(team)}</h1>
      <p className="mt-2 text-lead text-slate">{teamDetail(team)}</p>
      <p className="mt-block text-lead text-slate">The team page is coming soon.</p>
    </>
  );
}

/** A team's own page: a placeholder with its name until the team page is built (Phase 3). */
export default function TeamPage({ params }: PageProps<"/teams/[id]">) {
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-section">
      <Suspense fallback={null}>
        <Team params={params} />
      </Suspense>
    </main>
  );
}
