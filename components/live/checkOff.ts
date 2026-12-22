// =============================================================================
// Checking things off (Jed, Dec 8): click a storyline, or a fact or stat on an
// open tile, and it goes light gray; click it again and it comes back. DOM
// only, like opening a tile (TECH_RULES rules 1 and 2): one click listener on
// the board, attribute flips, no React render and no animation. The list of
// what is checked is handed back for the screen to keep; this file touches no
// storage and is never reached from the voice path.
//
// What can be checked carries data-check="story" | "fact" | "stat". Its key is
// its kind, its player (none for a storyline) and its words, so it is still
// checked after the board is drawn again, and a stat on a resting tile and on
// an open one are the same stat.
// =============================================================================

const ITEM = "[data-check]";

/** A checkable item's key, or null when it holds no words. */
export function checkKey(item: HTMLElement): string | null {
  const kind = item.dataset.check;
  const words = wordsOf(item);
  if (!kind || !words) return null;
  const tile = kind === "story" ? null : item.closest<HTMLElement>("[data-player]");
  const base = `${kind}|${tile?.dataset.player ?? ""}|${words}`;
  // The same words twice in one place (a season's and a career's PPG) are two items: later ones are numbered.
  const scope = tile ?? item.closest("[data-stories]");
  const twins = scope
    ? [...scope.querySelectorAll<HTMLElement>(ITEM)].filter((other) => other.dataset.check === kind && checkable(other) && wordsOf(other) === words)
    : [item];
  const n = twins.indexOf(item);
  return n > 0 ? `${base}#${n}` : base;
}

/** `data-words` says what a bare number is (a cell of an open player's stat table: "Last 5 REB"). */
const wordsOf = (item: HTMLElement) =>
  (item.dataset.words ?? (item.dataset.check === "stat" ? item.querySelector("dt")?.textContent : item.textContent))
    ?.replace(/^\*\s*/, "")
    .replace(/\s+/g, " ")
    .trim();

/** A resting tile's own stat line isn't checkable: a tap there opens the tile. */
const checkable = (item: Element) => !item.closest("[data-face='rest']");

export interface CheckOff {
  /** Marks every item whose key is in the list, and clears the rest. */
  set(keys: Iterable<string>): void;
  /** What is checked now. */
  keys(): string[];
  /** Stops listening. */
  destroy(): void;
}

/**
 * Makes the board's items checkable. `root` is the live board's element (the
 * left column and the tiles both sit in it); `onChange` hears each toggle
 * with everything checked, for the screen to keep.
 */
export function attachCheckOff(root: HTMLElement, onChange?: (keys: string[]) => void): CheckOff {
  const checked = new Set<string>();
  const paint = () => {
    for (const item of root.querySelectorAll<HTMLElement>(ITEM)) {
      const key = checkKey(item);
      item.toggleAttribute("data-done", Boolean(key && checkable(item) && checked.has(key)));
    }
  };
  const onClick = (event: MouseEvent) => {
    const item = (event.target as Element | null)?.closest<HTMLElement>(ITEM);
    if (!item || !root.contains(item) || !checkable(item)) return;
    const key = checkKey(item);
    if (!key) return;
    if (checked.has(key)) checked.delete(key);
    else checked.add(key);
    paint();
    onChange?.([...checked]);
  };
  root.addEventListener("click", onClick);
  // A storyline or tile drawn again by React (the game's pinned storylines changing) is marked again. Opening a tile only flips attributes, so this is quiet on the voice path.
  const redraw = new MutationObserver(() => {
    if (checked.size > 0) paint();
  });
  redraw.observe(root, { childList: true, subtree: true });
  return {
    set(keys) {
      checked.clear();
      for (const key of keys) checked.add(key);
      paint();
    },
    keys: () => [...checked],
    destroy: () => {
      root.removeEventListener("click", onClick);
      redraw.disconnect();
    },
  };
}
