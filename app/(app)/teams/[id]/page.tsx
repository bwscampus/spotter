import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Team } from "@/components/team/Team";
import { getViewer } from "@/lib/server/auth";
import { listPlayers } from "@/lib/server/repo/players";
import { storylinesOfTeam } from "@/lib/server/repo/storylines";
import { getTeam } from "@/lib/server/repo/teams";
import { teamName } from "@/lib/teams";

export const metadata: Metadata = { title: "Team" };

async function TeamForViewer({ params }: { params: PageProps<"/teams/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const viewer = await getViewer();
  const team = viewer.user ? await getTeam(viewer.user.id, id) : null;
  // Another account's team, or one that's gone, is simply not found.
  if (!viewer.user || !team) notFound();
  const [players, stories] = await Promise.all([listPlayers(viewer.user.id, team.id), storylinesOfTeam(viewer.user.id, team.id)]);
  return (
    <Team
      teamId={team.id}
      team={{ school: team.school, sport: team.sport }}
      title={[teamName(team), team.season].filter(Boolean).join(" ")}
      players={players}
      notes={{ color: team.color, coach: team.coach, storylines: team.storylines, cards: team.cards }}
      stories={stories}
    />
  );
}

/**
 * A team's own page (SPEC, "Individual Team Section"): no sub-header, the
 * team's name and year, one upload row and the player grid, with the color,
 * coach and storylines on their right. Wider than the other pages so the grid's
 * stats and storylines have room.
 */
export default function TeamRoute({ params }: PageProps<"/teams/[id]">) {
  return (
    <main className="mx-auto w-full max-w-[1440px] flex-1 px-gutter pt-block pb-block">
      <Suspense fallback={null}>
        <TeamForViewer params={params} />
      </Suspense>
    </main>
  );
}
