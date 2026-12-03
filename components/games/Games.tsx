"use client";

import { useRouter } from "next/navigation";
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

const game = (row: GameRow, page: string) => `/games/${encodeURIComponent(row.id)}/${page}`;

const LINKS: GameLinks = {
  edit: (row) => `${CREATE_GAME_PATH}?game=${encodeURIComponent(row.id)}`,
  micCheck: (row) => game(row, "mic-check"),
  testBoard: (row) => game(row, "test-board"),
  invite: (row) => game(row, "invite"),
  start: (row) => {
    const params = new URLSearchParams();
    if (row.home.id) params.set("home", row.home.id);
    if (row.away.id) params.set("away", row.away.id);
    if (row.neutral) params.set("neutral", "1");
    return `/games/start?${params}`;
  },
};

/** The Games tab wired to the server: Delete and the reminder switch through /api/games/[id]. Fresh on every visit. */
export function Games({ games, now }: { games: GameRow[]; now: number }) {
  const router = useRouter();
  return (
    <GamesList key={router.bfcacheId} games={games} now={now} links={LINKS} createHref={CREATE_GAME_PATH} onDelete={deleteGame} onReminders={saveReminders} />
  );
}
