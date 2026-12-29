import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LiveStatsSetup } from "@/components/game/LiveStatsSetup";
import { GAME_LINKS } from "@/lib/gameLinks";
import { pageAddress } from "@/lib/live/stats/sidearm";
import { getViewer } from "@/lib/server/auth";
import { mayUseLiveStats } from "@/lib/server/liveStats";
import { getStatsGame } from "@/lib/server/repo/liveStats";

export const metadata: Metadata = { title: "Live stats" };

async function Setup({ params }: { params: PageProps<"/games/[id]/live-stats">["params"] }) {
  await connection();
  const [{ id }, viewer] = await Promise.all([params, getViewer()]);
  // Not one of the accounts with live stats, or not their basketball game: not found.
  const game = viewer.user && mayUseLiveStats(viewer.user) ? await getStatsGame(viewer.user.id, id) : null;
  if (!game) notFound();
  return (
    <LiveStatsSetup
      gameId={id}
      home={game.home.school}
      away={game.away.school}
      saved={game.feed ? pageAddress(game.feed) : ""}
      board={game.status === "live" ? GAME_LINKS.resume({ id }) : GAME_LINKS.testBoard({ id })}
    />
  );
}

/** Links a game to its SIDEARM live stats (Jed, Dec 29), for the accounts that have them. */
export default function LiveStatsPage({ params }: PageProps<"/games/[id]/live-stats">) {
  return (
    <main className="mx-auto w-full max-w-[44rem] flex-1 px-gutter pt-block pb-block">
      <Suspense fallback={null}>
        <Setup params={params} />
      </Suspense>
    </main>
  );
}
