import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RecapScreen } from "@/components/recap/RecapScreen";
import { GAME_LINKS } from "@/lib/gameLinks";
import { nextScheduled } from "@/lib/games";
import { CREATE_GAME_PATH } from "@/lib/nav";
import { getViewer } from "@/lib/server/auth";
import { recordLater } from "@/lib/server/events";
import { listGames } from "@/lib/server/repo/games";
import { canPrint } from "@/lib/server/repo/print";
import { getRecap } from "@/lib/server/repo/recap";
import { sendFeedback } from "@/app/actions/feedback";
import { pronounce, saveScore, teach } from "./actions";

export const metadata: Metadata = { title: "Game over" };

async function GameRecap({ params }: { params: PageProps<"/games/[id]/recap">["params"] }) {
  await connection();
  const [{ id }, viewer] = await Promise.all([params, getViewer()]);
  // Another account's game, a game that's still live, or one that's gone: not found.
  const [recap, games, printable] = viewer.user
    ? await Promise.all([getRecap(viewer.user.id, id), listGames(viewer.user.id), canPrint(viewer.user.id, id)])
    : [null, [], false];
  if (!recap || !viewer.user) notFound();
  recordLater(viewer.user.id, "recap_viewed", {}, recap.view.gameId);
  const game = { id: recap.view.gameId };
  // "Invite a partner for next game": the next scheduled game's Invite, or Create Game when none is scheduled (Jed, Dec 6).
  const next = nextScheduled(games);
  // Print board only when there are teams to print: a game whose team was deleted has none.
  return (
    <RecapScreen
      view={recap.view}
      teams={recap.teach}
      links={{ next: CREATE_GAME_PATH, print: printable ? GAME_LINKS.print(game) : null, invite: next ? GAME_LINKS.invite(next) : CREATE_GAME_PATH }}
      actions={{ saveScore, teach, pronounce, feedback: sendFeedback }}
    />
  );
}

/**
 * The Post-Game Screen (SPEC; Jed, Dec 5): where End game goes, and where a
 * completed game's row in Games opens. The final score if the announcer types
 * it, tiles shown, the names said most, the names missed with Fix
 * pronunciation, and one big button to set up the next game.
 */
export default function RecapPage({ params }: PageProps<"/games/[id]/recap">) {
  return (
    <Suspense fallback={null}>
      <GameRecap params={params} />
    </Suspense>
  );
}
