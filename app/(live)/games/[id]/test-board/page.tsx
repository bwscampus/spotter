import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ds/Button";
import { LiveScreen } from "@/components/live/LiveScreen";
import { GAMES_PATH, signInHref } from "@/lib/nav";
import { getViewer } from "@/lib/server/auth";
import { recordLater } from "@/lib/server/events";
import { mayUseLiveStats } from "@/lib/server/liveStats";
import { getTestBoard } from "@/lib/server/repo/live";
import { hasFeed } from "@/lib/server/repo/liveStats";
import { liveHref, recapHref, START_ERRORS, testBoardHref } from "@/lib/startGame";
import { endLiveGame, pickName, rememberLayout, saveOrder } from "../live/actions";

export const metadata: Metadata = { title: "Test board" };

async function TestBoard({ params }: { params: PageProps<"/games/[id]/test-board">["params"] }) {
  await connection();
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer.user) redirect(signInHref(testBoardHref(id)));
  const found = await getTestBoard(viewer.user.id, id);
  if (found === "ended") redirect(recapHref(id));
  if (found === "live") redirect(liveHref(id));
  if (!found) notFound();
  if (found === "team_gone")
    return (
      <main className="mx-auto w-full max-w-[44rem] px-gutter py-block">
        <h1 className="text-hero font-light">Test board</h1>
        <p role="alert" className="mt-4 text-lead">
          {START_ERRORS.team_gone}
        </p>
        <ButtonLink className="mt-6" href={GAMES_PATH}>
          Go to Games
        </ButtonLink>
      </main>
    );
  recordLater(viewer.user.id, "test_board_opened", {}, id);
  const liveStats = mayUseLiveStats(viewer.user) && (await hasFeed(viewer.user.id, id));
  // End game and the name-pick save are never called in test mode (LiveScreen's `test`); they're passed because the screen takes them.
  return (
    <LiveScreen
      game={found.game}
      liveStats={liveStats}
      endGame={endLiveGame}
      rememberLayout={rememberLayout}
      pickName={pickName}
      saveOrder={saveOrder}
      test={{ gameDay: found.gameDay }}
    />
  );
}

/**
 * A scheduled game's test board (SPEC, Scheduled Games; Jed, Dec 6): the
 * game's real board with the mic on and nothing counted. Done testing goes
 * back to Games; on game day, Start game makes it the live game. Home, Games
 * and the day-before email all lead here.
 */
export default function TestBoardPage({ params }: PageProps<"/games/[id]/test-board">) {
  return (
    <Suspense fallback={null}>
      <TestBoard params={params} />
    </Suspense>
  );
}
