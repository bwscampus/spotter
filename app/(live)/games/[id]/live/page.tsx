import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { LiveScreen } from "@/components/live/LiveScreen";
import { signInHref } from "@/lib/nav";
import { getViewer } from "@/lib/server/auth";
import { mayUseLiveStats } from "@/lib/server/liveStats";
import { getLiveGame } from "@/lib/server/repo/live";
import { hasFeed } from "@/lib/server/repo/liveStats";
import { recapHref } from "@/lib/startGame";
import { endLiveGame, pickName, rememberLayout, saveOrder } from "./actions";

export const metadata: Metadata = { title: "Live game" };

async function Live({ params }: { params: PageProps<"/games/[id]/live">["params"] }) {
  await connection();
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer.user) redirect(signInHref(`/games/${encodeURIComponent(id)}/live`));
  const game = await getLiveGame(viewer.user.id, id);
  if (game === "ended") redirect(recapHref(id));
  if (!game) notFound();
  const liveStats = mayUseLiveStats(viewer.user) && (await hasFeed(viewer.user.id, id));
  return (
    <LiveScreen
      game={game}
      liveStats={liveStats}
      endGame={endLiveGame}
      rememberLayout={rememberLayout}
      pickName={pickName}
      saveOrder={saveOrder}
      booth={{ role: "host" }}
    />
  );
}

/** The live screen (Phase 5, Jed, Dec 3): everything is loaded before it shows, and nothing waits on the server once it's up. */
export default function LiveGamePage({ params }: PageProps<"/games/[id]/live">) {
  return (
    <Suspense fallback={null}>
      <Live params={params} />
    </Suspense>
  );
}
