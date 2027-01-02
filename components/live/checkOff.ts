import type { Grays } from "@/lib/live/said/grays";
import { factKey, shortId, storyKey, tableKeys, type Item } from "@/lib/live/said/items";

// =============================================================================
// Checking things off (Jed, Dec 8 and Jan 1): click a storyline, a fact or
// stat on an open tile, or a team stat or leader on a side board, and it goes
// light gray; click it again and it comes back. What the announcer says goes
// gray the same way, from the same list (lib/live/said/grays.ts). DOM only,
// like opening a tile (TECH_RULES rules 1 and 2): one click listener on the
// board, attribute flips, no React render and no animation. This file touches
// no storage.
//
// What can be checked carries data-check. Its name is one both laptops in a
// booth work out alike (lib/live/said/items.ts): its data-item when the
// component knows it, else made here from the storyline's key, or its tile's
// player and its words. So it's still gray after the board is drawn again.
// =============================================================================

const ITEM = "[data-check]";

const clean = (text: string | null | undefined) =>
  (text ?? "")
    .replace(/^\s*\*\s*/, "")
    .replace(/\s+/g, " ")
    .trim();

/** What an item says. `data-words`: its words without what's drawn beside them. */
const wordsOf = (item: HTMLElement) => clean(item.dataset.words ?? item.textContent);

/** A resting tile's own stat line isn't checkable: a tap there opens the tile. */
const checkable = (item: Element) => !item.closest("[data-face='rest']");

/** A stat's row and label, and its table's other labels, which say what kind of yards they are. */
function statOf(item: HTMLElement): { row: string; label: string; cols: string[]; rows: string[] } {
  const line = item.closest("tr");
  const table = item.closest("table");
  if (line && table) {
    const cells = [...line.children];
    const cols = [...table.querySelectorAll("thead th")].map((th) => clean(th.textContent));
    // The row's name is the first cell.
    return {
      row: clean(cells[0]?.textContent),
      label: cols[cells.indexOf(item) - 1] ?? "",
      cols,
      rows: [...table.querySelectorAll("tbody th")].map((th) => clean(th.textContent)),
    };
  }
  const labels = [...(item.parentElement?.children ?? [])].flatMap((cell) => (cell.querySelector("dt") ? [clean(cell.querySelector("dt")!.textContent)] : []));
  return { row: "Season", label: clean(item.querySelector("dt")?.textContent), cols: labels, rows: [] };
}

const valueOf = (item: HTMLElement) => {
  const dd = item.querySelector("dd");
  if (dd) return clean(dd.textContent);
  const label = item.querySelector("dt")?.textContent;
  const all = item.textContent ?? "";
  return clean(label ? all.replace(label, "") : all);
};

/** The name of a checkable item, or null when it holds no words. */
export function itemKey(item: HTMLElement, sport: string): string | null {
  if (item.dataset.item) return item.dataset.item;
  const kind = item.dataset.check;
  const story = item.closest<HTMLElement>("[data-story-key]")?.dataset.storyKey;
  if (kind === "story" && story) return storyKey(story);
  const player = item.closest<HTMLElement>("[data-player]")?.dataset.player;
  const words = wordsOf(item);
  if (!kind || !words) return null;
  if (kind === "stat" && player) {
    const { row, label, cols, rows } = statOf(item);
    const at = cols.indexOf(label);
    return at < 0 ? null : tableKeys(player, sport, { cols: cols.map((col) => ({ label: col })), rows: rows.map((name) => ({ name })) })(row, at, valueOf(item));
  }
  if (kind === "fact" && player) return factKey(player, words);
  // Only ever clicked: a coach line, a game, a box voice doesn't read.
  return `${kind}||${words.toLowerCase()}`;
}

/** Items only a click grays: on no list voice can use. */
const clicksOnly = (key: string) => /^\w+\|\|/.test(key);

export interface CheckOff {
  /** Draws the list as it is now: after something was said, or came from a partner. */
  paint(): void;
  /** Everything on this board voice can gray, with its value or words. Read off the voice path, when the board is drawn. */
  items(): Item[];
  destroy(): void;
}

/**
 * Makes the board's items checkable. `root` is the live board's element (the
 * side boards and the tiles all sit in it); `grays` is the one list; `onClick`
 * hears each toggle, for the screen to keep.
 */
export function attachCheckOff(
  root: HTMLElement,
  {
    sport,
    grays,
    onClick,
    onDraw,
    now = Date.now,
  }: {
    sport: string;
    grays: Grays;
    onClick?: (key: string, gray: boolean) => void;
    /** React drew some of the items again: what voice listens for may have changed. */
    onDraw?: () => void;
    now?: () => number;
  },
): CheckOff {
  let places = new Map<string, HTMLElement[]>();
  let ids = new Map<HTMLElement, string>();
  let painted = new Set<string>();

  // Each item's id and place, worked out when the board is drawn: graying one only looks it up.
  const index = () => {
    places = new Map();
    ids = new Map();
    const seen = new Map<Element, Map<string, number>>();
    for (const item of root.querySelectorAll<HTMLElement>(ITEM)) {
      const key = checkable(item) ? itemKey(item, sport) : null;
      if (!key) {
        item.removeAttribute("data-done");
        continue;
      }
      // The same words twice in one place (a season's and a career's PPG) are two items: later ones are numbered.
      const scope = item.closest("[data-player]") ?? item.closest("[data-stories]") ?? item;
      const counts = seen.get(scope) ?? new Map<string, number>();
      seen.set(scope, counts);
      const n = counts.get(key) ?? 0;
      counts.set(key, n + 1);
      const id = shortId(n ? `${key}#${n}` : key);
      ids.set(item, id);
      places.set(id, [...(places.get(id) ?? []), item]);
      item.toggleAttribute("data-done", grays.has(id));
    }
    painted = new Set(grays.ids());
  };
  const paint = () => {
    const now = new Set(grays.ids());
    for (const id of now) if (!painted.has(id)) for (const item of places.get(id) ?? []) item.setAttribute("data-done", "");
    for (const id of painted) if (!now.has(id)) for (const item of places.get(id) ?? []) item.removeAttribute("data-done");
    painted = now;
  };
  const click = (event: MouseEvent) => {
    const item = (event.target as Element | null)?.closest<HTMLElement>(ITEM);
    const id = item && root.contains(item) && ids.get(item);
    if (!id) return;
    const gray = grays.click(id, now());
    paint();
    onClick?.(itemKey(item, sport)!, gray);
  };
  index();
  root.addEventListener("click", click);
  // A storyline or tile drawn again by React is named and marked again. Opening a tile only flips attributes, so this is quiet on the voice path.
  const touches = (node: Node) =>
    node.nodeType === Node.ELEMENT_NODE ? (node as Element).matches(ITEM) || (node as Element).querySelector(ITEM) !== null : false;
  const redraw = new MutationObserver((changes) => {
    const ours = changes.some(({ type, target, addedNodes }) => {
      if (type === "attributes") return true;
      const within = (target.nodeType === Node.ELEMENT_NODE ? (target as Element) : target.parentElement)?.closest(ITEM);
      return Boolean(within) || [...addedNodes].some(touches);
    });
    if (!ours) return;
    index();
    onDraw?.();
  });
  redraw.observe(root, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["data-item", "data-story-key"] });
  return {
    paint,
    items: () =>
      [...ids.keys()].flatMap((item) => {
        const key = itemKey(item, sport);
        if (!key || clicksOnly(key) || key.startsWith("story|")) return [];
        return [{ key, value: /^(stat|team)\|/.test(key) ? valueOf(item) : wordsOf(item) }];
      }),
    destroy: () => {
      root.removeEventListener("click", click);
      redraw.disconnect();
    },
  };
}
