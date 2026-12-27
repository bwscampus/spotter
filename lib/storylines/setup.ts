import { boardOf, PINNED_PER_TEAM, type LiveStory, type RailStory, type StorySide, type Storyline, type StorylineSetup, type StoryText } from "./types";

// =============================================================================
// The announcer's choices applied to a game's storylines (Jed, Dec 4): their
// order, pins (12 a team at most; each team's top 12 until they choose), hidden ones, their
// own wording, and their own storylines. Pure: Create Game shows the result,
// and the live screen takes the pinned ones.
// =============================================================================

export interface Arranged {
  /** On the live screen, in order. */
  pinned: Storyline[];
  /** Kept but not shown on air, in order. */
  unpinned: Storyline[];
  hidden: Storyline[];
}

/** A choice-free setup: what a game starts from. */
export const NO_SETUP: StorylineSetup = { order: [], pinned: [], hidden: [], edits: {}, added: [] };

/** The rows with the announcer's wording, in their order (keys not in it follow, in the list's own order). */
function ordered(rows: readonly Storyline[], setup: StorylineSetup): Storyline[] {
  const all = [...rows, ...setup.added].map((row) => {
    const edit = setup.edits[row.key];
    return edit ? { ...row, headline: edit.headline, support: edit.support, sides: undefined } : row;
  });
  const at = new Map(setup.order.map((key, i) => [key, i]));
  return all
    .map((row, i) => ({ row, i }))
    .sort((a, b) => (at.get(a.row.key) ?? setup.order.length + a.i) - (at.get(b.row.key) ?? setup.order.length + b.i))
    .map(({ row }) => row);
}

/** The game's storylines as the announcer set them up, or as they start (setup null). */
export function arrange(rows: readonly Storyline[], setup: StorylineSetup | null): Arranged {
  const list = ordered(rows, setup ?? NO_SETUP);
  const hidden = new Set(setup?.hidden ?? []);
  const shown = list.filter((row) => !hidden.has(row.key));
  const pins = setup && new Set(setup.pinned);
  const room = { home: PINNED_PER_TEAM, away: PINNED_PER_TEAM };
  const pinned = shown.filter((row) => (!pins || pins.has(row.key)) && room[boardOf(row)]-- > 0);
  const on = new Set(pinned.map((row) => row.key));
  return { pinned, unpinned: shown.filter((row) => !on.has(row.key)), hidden: list.filter((row) => hidden.has(row.key)) };
}

/** The setup that keeps a list exactly as it shows now: the first choice made turns the defaults into choices. */
export function settle(rows: readonly Storyline[], setup: StorylineSetup | null): StorylineSetup {
  const { pinned, unpinned, hidden } = arrange(rows, setup);
  return {
    order: [...pinned, ...unpinned, ...hidden].map((row) => row.key),
    pinned: pinned.map((row) => row.key),
    hidden: hidden.map((row) => row.key),
    edits: setup?.edits ?? {},
    added: setup?.added ?? [],
  };
}

export type SetupChange =
  { kind: "pin" | "unpin" | "hide" | "show" | "up" | "down"; key: string } | { kind: "edit"; key: string; text: StoryText } | { kind: "add"; row: Storyline };

/** One change from Create Game. A pin past a team's 12, or a move past the end of its group, changes nothing. */
export function change(rows: readonly Storyline[], setup: StorylineSetup | null, what: SetupChange): StorylineSetup {
  const next = settle(rows, setup);
  const isFull = (row: Storyline | undefined) => !row || arrange(rows, setup).pinned.filter((p) => boardOf(p) === boardOf(row)).length >= PINNED_PER_TEAM;
  const without = (list: string[], key: string) => list.filter((k) => k !== key);
  switch (what.kind) {
    case "pin":
      if (next.pinned.includes(what.key) || isFull([...rows, ...next.added].find((row) => row.key === what.key))) return next;
      // Pinned ones lead the list, so a new pin goes to the end of them.
      return { ...next, pinned: [...next.pinned, what.key], order: placeAfter(without(next.order, what.key), what.key, next.pinned.at(-1)) };
    case "unpin":
      return {
        ...next,
        pinned: without(next.pinned, what.key),
        order: placeAfter(without(next.order, what.key), what.key, next.pinned.filter((k) => k !== what.key).at(-1)),
      };
    case "hide":
      return { ...next, pinned: without(next.pinned, what.key), hidden: [...without(next.hidden, what.key), what.key] };
    case "show":
      return { ...next, hidden: without(next.hidden, what.key) };
    case "up":
    case "down":
      return { ...next, order: move(rows, next, what.key, what.kind === "up" ? -1 : 1) };
    case "edit":
      return { ...next, edits: { ...next.edits, [what.key]: what.text } };
    case "add": {
      const pin = !isFull(what.row);
      const added = [...next.added, what.row];
      const pinned = pin ? [...next.pinned, what.row.key] : next.pinned;
      return { ...next, added, pinned, order: placeAfter(next.order, what.row.key, pin ? next.pinned.at(-1) : next.order.at(-1)) };
    }
  }
}

/** `order` with `key` put just after `after` (at the start when there's none). */
function placeAfter(order: string[], key: string, after: string | undefined): string[] {
  const list = order.filter((k) => k !== key);
  const at = after === undefined ? 0 : list.indexOf(after) + 1;
  return [...list.slice(0, at), key, ...list.slice(at)];
}

/** Swaps a storyline with its neighbor on the same team's board, in its own group (pinned, not pinned, hidden). */
function move(rows: readonly Storyline[], setup: StorylineSetup, key: string, by: -1 | 1): string[] {
  const { pinned, unpinned, hidden } = arrange(rows, setup);
  const mine = [pinned, unpinned, hidden].find((list) => list.some((row) => row.key === key));
  const board = mine && boardOf(mine.find((row) => row.key === key)!);
  if (!mine) return setup.order;
  const group = mine.filter((row) => boardOf(row) === board);
  const i = group.findIndex((row) => row.key === key);
  const other = group[i + by];
  if (!other) return setup.order;
  const order = [...setup.order];
  const a = order.indexOf(key);
  const b = order.indexOf(other.key);
  [order[a], order[b]] = [order[b], order[a]];
  return order;
}

/** A team's pinned storylines, in order: its own, and those about both teams told its way. */
export function onAir(pinned: readonly Storyline[], side: StorySide): LiveStory[] {
  return pinned
    .filter((row) => row.side === side || row.side === "both")
    .map((row) => {
      const told = (row.side === "both" && row.sides?.[side]) || row;
      return { key: row.key, headline: told.headline, support: told.support, playerId: row.playerId };
    });
}

/** Every pinned storyline once, in the announcer's order: the live screen's storyline boards and the top of each printed page. */
export const onRail = (pinned: readonly Storyline[]): RailStory[] =>
  pinned.map((row) => ({ key: row.key, headline: row.headline, support: row.support, playerId: row.playerId, side: row.side }));
