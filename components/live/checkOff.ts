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
  const words = (kind === "stat" ? item.querySelector("dt")?.textContent : item.textContent)?.replace(/^\*\s*/, "").replace(/\s+/g, " ").trim();
  if (!kind || !words) return null;
  const player = kind === "story" ? "" : (item.closest<HTMLElement>("[data-player]")?.dataset.player ?? "");
  return `${kind}|${player}|${words}`;
}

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
  return {
    set(keys) {
      checked.clear();
      for (const key of keys) checked.add(key);
      paint();
    },
    keys: () => [...checked],
    destroy: () => root.removeEventListener("click", onClick),
  };
}
