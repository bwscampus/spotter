import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { LiveScreen } from "@/components/live/LiveScreen";
import { signInHref } from "@/lib/nav";
import { getViewer } from "@/lib/server/auth";
import { getPartnerBoard } from "@/lib/server/repo/booth";
import { endLiveGame, rememberLayout } from "../../../[id]/live/actions";
import { leaveBooth, partnerPick } from "./actions";

export const metadata: Metadata = { title: "Live game" };

async function PartnerLive({ params }: { params: PageProps<"/games/booth/[gameId]/live">["params"] }) {
  await connection();
  const { gameId } = await params;
  const viewer = await getViewer();
  if (!viewer.user) redirect(signInHref(`/games/booth/${encodeURIComponent(gameId)}/live`));
  const board = await getPartnerBoard(viewer.user.id, gameId);
  // Over, or no longer in it: their own copy, if they opened the board, is on Games.
  if (board === "ended") redirect("/games");
  if (!board) notFound();
  return (
    <LiveScreen
      game={board.game}
      endGame={endLiveGame}
      rememberLayout={rememberLayout}
      pickName={partnerPick}
      booth={{ role: "partner", host: board.host, leave: leaveBooth }}
    />
  );
}

/** A booth partner's board (SPEC, Booth Partner Invite; Jed, Dec 6): the host's game, with their own mic, their own board choice and Leave game. */
export default function PartnerLivePage({ params }: PageProps<"/games/booth/[gameId]/live">) {
  return (
    <Suspense fallback={null}>
      <PartnerLive params={params} />
    </Suspense>
  );
}
