import { connection } from "next/server";
import { matchup } from "@/lib/games";
import { getViewer } from "@/lib/server/auth";
import { listGames } from "@/lib/server/repo/games";

/**
 * A game's Mic check, Test board, Invite or Print board until its phase builds
 * it (Jed, Dec 2 and 5): what it is, for which game, and "Coming soon." Another
 * account's game, or one that's gone, names no game.
 */
export async function GamePlaceholder({ title, params }: { title: string; params: Promise<{ id: string }> }) {
  await connection();
  const [{ id }, viewer] = await Promise.all([params, getViewer()]);
  const game = viewer.user ? (await listGames(viewer.user.id)).find((row) => row.id === id) : undefined;
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      <h1 className="text-hero font-light">{title}</h1>
      {game ? <p className="mt-2 text-lead">{matchup(game)}</p> : null}
      <p className="mt-4 text-lead text-slate">Coming soon.</p>
    </main>
  );
}
