import type { GameRow } from "@/lib/games";
import { CREATE_GAME_PATH } from "@/lib/nav";

// Where a game's buttons go (Games tab and Home; Jed, Dec 2 and 3).

const game = (row: Pick<GameRow, "id">, page: string) => `/games/${encodeURIComponent(row.id)}/${page}`;

export const GAME_LINKS = {
  /** A click on the row, and its Edit: Create Game, filled in, to change it. */
  edit: (row: Pick<GameRow, "id">) => `${CREATE_GAME_PATH}?game=${encodeURIComponent(row.id)}`,
  testBoard: (row: Pick<GameRow, "id">) => game(row, "test-board"),
  invite: (row: Pick<GameRow, "id">) => game(row, "invite"),
  /** Start game (Phase 5): the start page makes it live and opens the live screen. */
  start: (row: Pick<GameRow, "id">) => `/games/start?game=${encodeURIComponent(row.id)}`,
  /** The same once "Start it now?" has been answered (Jed, Dec 30): the start page doesn't ask again. */
  startAnyway: (row: Pick<GameRow, "id">) => `/games/start?game=${encodeURIComponent(row.id)}&anyway=1`,
  /** A live game's Resume (Jed, Dec 3): straight back to its live screen. */
  resume: (row: Pick<GameRow, "id">) => game(row, "live"),
  /** A completed game's row (Jed, Dec 5): its recap. */
  recap: (row: Pick<GameRow, "id">) => game(row, "recap"),
  /** Print (Jed, Dec 5 and 6): a scheduled game's row in Games, and the post-game page's Print board. */
  print: (row: Pick<GameRow, "id">) => game(row, "print"),
};
