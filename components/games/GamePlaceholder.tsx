import { connection } from "next/server";
import type { EventName } from "@/lib/analytics/events";
import { matchup } from "@/lib/games";
import { getViewer } from "@/lib/server/auth";
import { recordLater } from "@/lib/server/events";
import { listGames } from "@/lib/server/repo/games";

/**
 * A game's Test board until its phase builds it (Jed, Dec 2 and 5): what it is, for which game, and "Coming soon." Another
 * account's game, or one that's gone, names no game. `event` is recorded when it opens for the game's own account
 * (test_board_opened: Home, Games, the day-before email and Start before game day all land here).
 */
export async function GamePlaceholder({ title, params, event }: { title: string; params: Promise<{ id: string }>; event?: EventName }) {
  await connection();
  const [{ id }, viewer] = await Promise.all([params, getViewer()]);
  const game = viewer.user ? (await listGames(viewer.user.id)).find((row) => row.id === id) : undefined;
  if (game && viewer.user && event) recordLater(viewer.user.id, event, {}, game.id);
  return (
    <main className="mx-auto w-full max-w-[1120px] flex-1 px-gutter pt-block pb-block">
      <h1 className="text-hero font-light">{title}</h1>
      {game ? <p className="mt-2 text-lead">{matchup(game)}</p> : null}
      <p className="mt-4 text-lead text-slate">Coming soon.</p>
    </main>
  );
}
