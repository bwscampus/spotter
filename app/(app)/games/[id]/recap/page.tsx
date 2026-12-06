import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RecapScreen } from "@/components/recap/RecapScreen";
import { GAME_LINKS } from "@/lib/gameLinks";
import { CREATE_GAME_PATH } from "@/lib/nav";
import { getViewer } from "@/lib/server/auth";
import { getRecap } from "@/lib/server/repo/recap";
import { pronounce, saveScore, teach } from "./actions";

export const metadata: Metadata = { title: "Game over" };

async function GameRecap({ params }: { params: PageProps<"/games/[id]/recap">["params"] }) {
  await connection();
  const [{ id }, viewer] = await Promise.all([params, getViewer()]);
  // Another account's game, a game that's still live, or one that's gone: not found.
  const recap = viewer.user ? await getRecap(viewer.user.id, id) : null;
  if (!recap) notFound();
  const game = { id: recap.view.gameId };
  return (
    <RecapScreen
      view={recap.view}
      teams={recap.teach}
      links={{ next: CREATE_GAME_PATH, print: GAME_LINKS.print(game), invite: GAME_LINKS.invite(game) }}
      actions={{ saveScore, teach, pronounce }}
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
