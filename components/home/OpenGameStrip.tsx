"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { buttonClass } from "@/components/ds/Button";
import { liveHref } from "@/components/game/LiveNamesGame";
import { gameTitle, getGameSnapshot, getServerGameSnapshot, subscribeGameSnapshot } from "@/lib/game/snapshot";

/**
 * A game still open in this browser, with the way back to its board. A game
 * stays open until End game, so leaving the board for Home loses nothing.
 * Ending it is done on the board itself, where the recap follows.
 */
export function OpenGameStrip() {
  const game = useSyncExternalStore(subscribeGameSnapshot, getGameSnapshot, getServerGameSnapshot);
  if (!game) return null;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 border-2 border-sb-ink bg-sb-highlighter px-4 py-2.5">
      <span className="text-base">
        <b>Game in progress:</b> {gameTitle(game)}
      </span>
      <Link href={liveHref(game.gameId)} className={buttonClass("ink")}>
        Back to the board
      </Link>
    </div>
  );
}
