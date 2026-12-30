import type { Metadata } from "next";
import { Suspense } from "react";
import { StartGame } from "@/components/game/StartGame";
import { getViewer } from "@/lib/server/auth";
import { getScheduledGame } from "@/lib/server/repo/games";
import { startGame } from "./actions";

export const metadata: Metadata = { title: "Starting the game" };

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

async function Start({ searchParams }: { searchParams: PageProps<"/games/start">["searchParams"] }) {
  const params = await searchParams;
  const game = one(params.game);
  const request = game ? { game } : { homeId: one(params.home), awayId: one(params.away), neutral: one(params.neutral) === "1" };
  const back = `/games/start?${new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])))}`;
  // A game on another day is asked about first (Jed, Dec 30), unless its row already asked (`anyway`).
  const viewer = game && params.anyway !== "1" ? await getViewer() : null;
  const scheduled = viewer?.user ? await getScheduledGame(viewer.user.id, game) : null;
  return <StartGame request={request} back={back} start={startGame} startsAt={scheduled?.startsAt ?? null} />;
}

/**
 * Start game, from Home, Games or Create Game (Phase 5): `?game=<id>` for a
 * scheduled game, `?home&away&neutral` for one that wasn't. `&anyway=1`: "Start
 * it now?" has been answered. The page changes nothing itself; its client asks the start action once (components/game/StartGame.tsx).
 */
export default function StartGamePage({ searchParams }: PageProps<"/games/start">) {
  return (
    <Suspense fallback={null}>
      <Start searchParams={searchParams} />
    </Suspense>
  );
}
