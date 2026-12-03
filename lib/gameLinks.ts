import type { GameRow } from "@/lib/games";
import { CREATE_GAME_PATH } from "@/lib/nav";

// Where a scheduled game's buttons go (Games tab and Home; Jed, Dec 2).

const game = (row: Pick<GameRow, "id">, page: string) => `/games/${encodeURIComponent(row.id)}/${page}`;

export const GAME_LINKS = {
  /** A click on the row: Create Game, filled in, to change it. */
  edit: (row: Pick<GameRow, "id">) => `${CREATE_GAME_PATH}?game=${encodeURIComponent(row.id)}`,
  micCheck: (row: Pick<GameRow, "id">) => game(row, "mic-check"),
  testBoard: (row: Pick<GameRow, "id">) => game(row, "test-board"),
  invite: (row: Pick<GameRow, "id">) => game(row, "invite"),
  start: (row: Pick<GameRow, "home" | "away" | "neutral">) => {
    const params = new URLSearchParams();
    if (row.home.id) params.set("home", row.home.id);
    if (row.away.id) params.set("away", row.away.id);
    if (row.neutral) params.set("neutral", "1");
    return `/games/start?${params}`;
  },
};
