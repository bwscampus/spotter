import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CreateGameScreen } from "@/components/game/CreateGameScreen";
import type { GameTeam } from "@/lib/createGame";
import { getViewer } from "@/lib/server/auth";
import { getScheduledGame } from "@/lib/server/repo/games";
import { listTeams } from "@/lib/server/repo/teams";

export const metadata: Metadata = { title: "Create game" };

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

async function CreateGameForViewer({ searchParams }: { searchParams: PageProps<"/games/new">["searchParams"] }) {
  await connection();
  const viewer = await getViewer();
  // proxy.ts sends a signed-out visitor to sign-in first, so this is only a backstop.
  if (!viewer.user) return null;
  const params = await searchParams;
  const teams: GameTeam[] = (await listTeams(viewer.user.id)).map(({ id, school, mascot, sport, season, color }) => ({
    id,
    school,
    mascot,
    sport,
    season,
    color,
  }));
  // The address's teams (a rematch, a start that asked to sign in): only the account's own fill a line.
  const find = (id: string | null | undefined) => teams.find((team) => team.id === id) ?? null;
  // ?game=<id>: a scheduled game's row on Games, opened to change it (Jed, Dec 2). Only the account's own.
  const gameId = one(params.game);
  const editing = gameId ? await getScheduledGame(viewer.user.id, gameId) : null;
  if (editing) {
    return (
      <CreateGameScreen
        teams={teams}
        initial={{ home: find(editing.homeId), away: find(editing.awayId), neutral: editing.neutral }}
        editing={{ id: editing.id, startsAt: editing.startsAt, picks: editing.picks, storylines: editing.storylines }}
      />
    );
  }
  const away = find(one(params.away));
  // With one team there's nothing to choose: it's in the Home line already, and the page asks for the other (Jed, Dec 30).
  const home = find(one(params.home)) ?? (teams.length === 1 && !away ? teams[0] : null);
  return <CreateGameScreen teams={teams} initial={{ home, away: away?.id === home?.id ? null : away, neutral: one(params.neutral) === "1" }} />;
}

/** Create Game (SPEC, Create Game; Jed, Dec 2). */
export default function CreateGamePage({ searchParams }: PageProps<"/games/new">) {
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      <Suspense fallback={<h1 className="text-hero font-light">Create game</h1>}>
        <CreateGameForViewer searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
