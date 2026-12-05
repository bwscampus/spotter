import type { GameRow } from "@/lib/games";
import { CREATE_GAME_PATH } from "@/lib/nav";

// Where a game's buttons go (Games tab and Home; Jed, Dec 2 and 3).

const game = (row: Pick<GameRow, "id">, page: string) => `/games/${encodeURIComponent(row.id)}/${page}`;

export const GAME_LINKS = {
  /** A click on the row: Create Game, filled in, to change it. */
  edit: (row: Pick<GameRow, "id">) => `${CREATE_GAME_PATH}?game=${encodeURIComponent(row.id)}`,
  micCheck: (row: Pick<GameRow, "id">) => game(row, "mic-check"),
  testBoard: (row: Pick<GameRow, "id">) => game(row, "test-board"),
  invite: (row: Pick<GameRow, "id">) => game(row, "invite"),
  /** Start game (Phase 5): the start page makes it live and opens the live screen, or the mic check before game day. */
  start: (row: Pick<GameRow, "id">) => `/games/start?game=${encodeURIComponent(row.id)}`,
  /** A live game's Resume (Jed, Dec 3): straight back to its live screen. */
  resume: (row: Pick<GameRow, "id">) => game(row, "live"),
  /** A completed game's row (Jed, Dec 5): its recap. */
  recap: (row: Pick<GameRow, "id">) => game(row, "recap"),
  /** The post-game page's Print board (Jed, Dec 5). */
  print: (row: Pick<GameRow, "id">) => game(row, "print"),
};
