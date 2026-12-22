import type { View } from "./prep/place";
import { hasPrepBoard } from "./prep/sections";

// =============================================================================
// Which boards each sport has (Jed, Dec 22): one built-in board, seen as Boxes
// or Rows, and any boards of your own. Basketball, baseball, softball,
// football, volleyball and ice hockey get the prep board; the other sports
// keep number rows. The last one used is saved per sport (users.board_layouts,
// 0050) and opens next time. With no board of your own there's nothing to
// pick, so the built-in one just opens.
// =============================================================================

type Mine = `mine:${string}`;
/** The built-in board in a view ("a" in a sport with number rows, which has one), or one of your own. */
export type LayoutKey = View | "a" | Mine;

/** One of your own boards (Jed, Dec 7: several, each with a name), for its sport only (components/live/layouts/TemplateBoard.tsx): "mine:" and its id. */
export const mineKey = (id: string): Mine => `mine:${id}`;
export const isMine = (key: string): key is Mine => /^mine:[0-9a-f-]{36}$/.test(key);

/** The board of yours a key means, or null: another key, or a board you deleted. */
export function mineFor<T extends { id: string }>(key: LayoutKey | null, boards: readonly T[]): T | null {
  return key === null ? null : (boards.find((board) => mineKey(board.id) === key) ?? null);
}

type Named = { id: string; name: string };
export type LayoutOption = { key: LayoutKey; name: string; from: string };

const VIEWS: readonly View[] = ["boxes", "rows"];
const isView = (key: unknown): key is View => VIEWS.includes(key as View);

/** The view a key draws the built-in board in, or null: one of your own, or a sport with number rows. */
export const viewOf = (key: LayoutKey | null): View | null => (isView(key) ? key : null);

/** Where a sport's Boxes or Rows is kept while one of your own boards is the one used last. */
const viewKey = (sport: string) => `${sport}:view`;

const record = (saved: unknown): Record<string, unknown> =>
  typeof saved === "object" && saved !== null && !Array.isArray(saved) ? (saved as Record<string, unknown>) : {};

/** The built-in board in the view this sport was last seen in: Boxes until they switch (Jed, Dec 22). */
export function builtIn(sport: string, saved: unknown = null): LayoutKey {
  if (!hasPrepBoard(sport)) return "a";
  const last = record(saved);
  return isView(last[sport]) ? last[sport] : isView(last[viewKey(sport)]) ? (last[viewKey(sport)] as View) : "boxes";
}

/** The boards a sport offers, in the picker's order: the built-in one, then your own. */
export function layoutsFor(sport: string, mine: readonly Named[] = [], key: LayoutKey = builtIn(sport)): LayoutOption[] {
  const own = mine.map((board): LayoutOption => ({ key: mineKey(board.id), name: board.name, from: "Your own board" }));
  const board: LayoutOption = hasPrepBoard(sport)
    ? { key, name: "StatCast board", from: "Every player, their stats and storylines, in boxes or rows" }
    : { key, name: "Number rows", from: "Both rosters in number order" };
  return [board, ...own];
}

/** True when the sport offers this board (one of yours only while you have it). */
export function isLayoutKey(sport: string, key: unknown, mine: readonly Named[] = []): key is LayoutKey {
  if (typeof key !== "string") return false;
  return (hasPrepBoard(sport) ? isView(key) : key === "a") || mine.some((board) => mineKey(board.id) === key);
}

/** What to save when a board is opened: the board, and for the built-in one its view on its own too. */
export const layoutPatch = (sport: string, key: LayoutKey): Record<string, string> => ({ [sport]: key, ...(isView(key) ? { [viewKey(sport)]: key } : {}) });

/**
 * The board this sport opens with, or null: the picker asks first, only when
 * they have boards of their own and never chose. A saved board that's gone
 * from the catalog opens the built-in one in Boxes.
 */
export function savedLayout(saved: unknown, sport: string, mine: readonly Named[] = []): LayoutKey | null {
  const key = record(saved)[sport];
  if (isLayoutKey(sport, key, mine)) return key;
  if (mine.length > 0 && (typeof key !== "string" || isMine(key))) return null;
  return builtIn(sport, saved);
}
