import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ds/Button";
import { matchup } from "@/lib/games";
import { CREATE_GAME_PATH } from "@/lib/nav";
import { getViewer } from "@/lib/server/auth";
import { getGameMatchup } from "@/lib/server/repo/live";

export const metadata: Metadata = { title: "Game over" };

async function Recap({ params }: { params: PageProps<"/games/[id]/recap">["params"] }) {
  await connection();
  const [{ id }, viewer] = await Promise.all([params, getViewer()]);
  const game = viewer.user ? await getGameMatchup(viewer.user.id, id) : null;
  if (!game || game.status !== "ended") notFound();
  const names = { home: { id: null, name: game.home }, away: { id: null, name: game.away }, neutral: game.neutral };
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      <h1 className="text-hero font-light text-balance">Game over</h1>
      <p className="mt-2 text-lead">{matchup(names)}</p>
      <p className="mt-4 text-lead text-slate">Your recap is coming soon.</p>
      <ButtonLink href={CREATE_GAME_PATH} className="mt-block min-h-16 px-10 text-lead">
        Set up your next game
      </ButtonLink>
    </main>
  );
}

/** Where End game goes until the recap is built (Jed, Dec 3): the matchup, the recap to come, and one big button to set up the next game (SPEC, Post-Game Screen). */
export default function RecapPage({ params }: PageProps<"/games/[id]/recap">) {
  return (
    <Suspense fallback={null}>
      <Recap params={params} />
    </Suspense>
  );
}
