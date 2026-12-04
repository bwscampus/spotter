// =============================================================================
// The left column's storylines, as plain DOM (Phase 5, Jed, Dec 4).
//
// - lightStories: a player's storylines are highlighted ([data-lit]) while
//   their tile is open. Attribute flips only, so the voice step can call it
//   on its path (TECH_RULES rule 1).
// - fitStories: which storylines fit their team's list, measured whenever the
//   column changes size, off the voice path. The list shows whole lines only
//   (a storyline that doesn't fit wraps into a hidden second column); the
//   ones that didn't fit are marked [data-cut] and the last one showing
//   [data-last], and the list's --swap-order puts a highlighted, cut one in
//   the last one's place (CSS in app/globals.css).
// =============================================================================

const ITEMS = "[data-stories] > [data-story]";

/** Highlights the storylines of the players whose tiles are open, and only those. */
export function lightStories(root: ParentNode | null, open: Iterable<string>) {
  if (!root) return;
  const lit = new Set(open);
  for (const item of root.querySelectorAll<HTMLElement>(ITEMS)) {
    const player = item.dataset.storyPlayer;
    item.toggleAttribute("data-lit", Boolean(player && lit.has(player)));
  }
}

/** Marks what fits in each team's list. A storyline is shown when it sits in the list's first column. */
export function fitStories(root: ParentNode | null) {
  if (!root) return;
  for (const list of root.querySelectorAll<HTMLElement>("[data-stories]")) {
    const items = [...list.querySelectorAll<HTMLElement>(":scope > [data-story]")];
    // Measured as drawn without a swap in place.
    list.setAttribute("data-measuring", "");
    const left = list.getBoundingClientRect().left;
    let last: HTMLElement | null = null;
    for (const item of items) {
      const shows = item.getBoundingClientRect().left - left < 1;
      item.toggleAttribute("data-cut", !shows);
      item.removeAttribute("data-last");
      if (shows) last = item;
    }
    list.removeAttribute("data-measuring");
    const cut = items.some((item) => item.hasAttribute("data-cut"));
    if (last && cut) last.setAttribute("data-last", "");
    list.style.setProperty("--swap-order", String(last ? Number(last.style.order || 0) + 1 : 0));
  }
}
