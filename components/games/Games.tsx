"use client";

import { useRouter } from "next/navigation";
import { GAME_LINKS } from "@/lib/gameLinks";
import { CREATE_GAME_PATH } from "@/lib/nav";
import type { GameRow } from "@/lib/games";
import { GamesList, type GameLinks } from "./GamesList";

/** Deletes a game for real. keepalive: it still goes when the page is being left. */
async function deleteGame(id: string): Promise<boolean> {
  try {
    const response = await fetch(`/api/games/${encodeURIComponent(id)}`, { method: "DELETE", keepalive: true });
    // Already gone counts as deleted.
    return response.ok || response.status === 404;
  } catch {
    return false;
  }
}

async function saveReminders(id: string, on: boolean): Promise<boolean> {
  try {
    const response = await fetch(`/api/games/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reminders: on }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

const LINKS: GameLinks = GAME_LINKS;

/** The Games tab wired to the server: Delete and the reminder switch through /api/games/[id]. Fresh on every visit. */
export function Games({ games, now, remindersOff = false, liveStats = false }: { games: GameRow[]; now: number; remindersOff?: boolean; liveStats?: boolean }) {
  const router = useRouter();
  return (
    <GamesList
      key={router.bfcacheId}
      games={games}
      now={now}
      links={LINKS}
      liveStats={liveStats}
      createHref={CREATE_GAME_PATH}
      onDelete={deleteGame}
      onReminders={saveReminders}
      remindersOff={remindersOff}
    />
  );
}
