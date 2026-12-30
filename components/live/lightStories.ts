// =============================================================================
// A player's storylines on the storyline boards are highlighted ([data-lit]) while
// their tile is open (Phase 5, Jed, Dec 4). The board writer calls it after
// every open and close, voice's included, so it's on the voice path (TECH_RULES
// rule 1): attribute flips only, no layout read, nothing awaited or stored
// (test/cardPathIsolation.test.ts).
// =============================================================================

import { closeSchedules } from "./schedule";

const ITEMS = "[data-stories] > [data-story]";

/** Highlights the storylines of the players whose tiles are open, and only those. */
export function lightStories(root: ParentNode | null, open: Iterable<string>) {
  if (!root) return;
  const lit = new Set(open);
  for (const item of root.querySelectorAll<HTMLElement>(ITEMS)) {
    const player = item.dataset.storyPlayer;
    item.toggleAttribute("data-lit", Boolean(player && lit.has(player)));
  }
  // A schedule left open is never over the player who was just called (Jed, Dec 30).
  closeSchedules(root);
}
