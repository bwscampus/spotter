// =============================================================================
// Which boards each sport has (Phase 5, Jed, Dec 3): basketball and football
// three each, volleyball, baseball and ice hockey one each. The first game of
// a sport asks which (no default: "C should not be a default"); every later
// game opens with the one used last (users.board_layouts, 0050), and the "…"
// menu switches it. Sports without boards of their own use number rows, and
// softball uses baseball's lineup card (DECISIONS, Dec 3).
// =============================================================================

type Mine = `mine:${string}`;
export type LayoutKey = "a" | "b" | "c" | Mine;

/** One of your own boards (Jed, Dec 7: several, each with a name), for its sport only (components/live/layouts/TemplateBoard.tsx): "mine:" and its id. */
export const mineKey = (id: string): Mine => `mine:${id}`;
export const isMine = (key: string): key is Mine => /^mine:[0-9a-f-]{36}$/i.test(key);

/** The board of yours a key means, or null: another key, or a board you deleted. */
export function mineFor<T extends { id: string }>(key: LayoutKey | null, boards: readonly T[]): T | null {
  return key === null ? null : (boards.find((board) => mineKey(board.id) === key) ?? null);
}

type Named = { id: string; name: string };
export type LayoutOption = { key: LayoutKey; name: string; from: string; preview: string };

/** The board a layout draws, by component (components/live/layouts). */
export type LayoutId =
  "basketball-a" | "basketball-b" | "basketball-c" | "football-a" | "football-b" | "football-c" | "volleyball-a" | "baseball-a" | "hockey-a" | "rows-a";

const option = (key: LayoutKey, name: string, from: string, preview: string): LayoutOption => ({ key, name, from, preview });

const BASKETBALL = [
  option("a", "Box board", "After your college and pro boards", "basketball-a"),
  option("b", "Card grid", "After your football board photo", "basketball-b"),
  option("c", "Number rows", "After your basketball prep board", "basketball-c"),
];
const FOOTBALL = [
  option("a", "Unit boxes", "After your spotting board: position groups, two-deep", "football-a"),
  option("b", "Formation", "After broadcasters' formation charts: offense facing defense", "football-b"),
  option("c", "Number rows", "After the number-order roster on two-deep boards", "football-c"),
];
const BASEBALL = [option("a", "Lineup card", "After the PA scorecard: batting order, pitchers, bench", "baseball-a")];
const ROWS = [option("a", "Number rows", "Both rosters in number order", "basketball-c")];

const CATALOG: Record<string, { options: LayoutOption[]; ids: Partial<Record<LayoutKey, LayoutId>> }> = {
  basketball: { options: BASKETBALL, ids: { a: "basketball-a", b: "basketball-b", c: "basketball-c" } },
  football: { options: FOOTBALL, ids: { a: "football-a", b: "football-b", c: "football-c" } },
  volleyball: {
    options: [option("a", "Rotation", "After the starting lineup: serving order, libero apart", "volleyball-a")],
    ids: { a: "volleyball-a" },
  },
  baseball: { options: BASEBALL, ids: { a: "baseball-a" } },
  softball: { options: BASEBALL, ids: { a: "baseball-a" } },
  ice_hockey: {
    options: [option("a", "Line chart", "After the rink-side line chart: lines, pairs, goalies", "hockey-a")],
    ids: { a: "hockey-a" },
  },
};
const OTHER = { options: ROWS, ids: { a: "rows-a" } as Partial<Record<LayoutKey, LayoutId>> };

/** The boards a sport offers, in the picker's order; your own boards for this sport last. */
export function layoutsFor(sport: string, mine: readonly Named[] = []): LayoutOption[] {
  const options = (CATALOG[sport] ?? OTHER).options;
  return [...options, ...mine.map((board) => option(mineKey(board.id), board.name, "Your own board", ""))];
}

/** True when the sport offers this board (one of yours only while you have it). */
export function isLayoutKey(sport: string, key: unknown, mine: readonly Named[] = []): key is LayoutKey {
  return typeof key === "string" && layoutsFor(sport, mine).some((o) => o.key === key);
}

/** The component a sport's board key draws. */
export function layoutId(sport: string, key: LayoutKey): LayoutId {
  const entry = CATALOG[sport] ?? OTHER;
  return entry.ids[key] ?? entry.ids.a!;
}

/** The board this sport opens with: the one used last, or null (the picker asks first). One of your own only while you have it. */
export function savedLayout(saved: unknown, sport: string, mine: readonly Named[] = []): LayoutKey | null {
  if (typeof saved !== "object" || saved === null || Array.isArray(saved)) return null;
  const key = (saved as Record<string, unknown>)[sport];
  return isLayoutKey(sport, key, mine) ? key : null;
}
