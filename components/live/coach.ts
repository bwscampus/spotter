// =============================================================================
// A coach whose name was just said (Jed, Jan 2): their line under the team's
// name grows to show what else is known, or, with nothing more to show, gets a
// thin edge. Both are drawn with the board (prep/Coach.tsx), so this is an
// attribute flip like a tile's (TECH_RULES rules 1 and 2): no React render, no
// animation, nothing awaited or stored. One coach at a time.
// =============================================================================

const SAID = "data-said";

/** True when something on the board changed. */
export function sayCoach(root: ParentNode, side: "home" | "away"): boolean {
  let changed = false;
  for (const el of root.querySelectorAll<HTMLElement>("[data-coach]")) {
    const on = el.dataset.coach === side;
    if (el.hasAttribute(SAID) === on) continue;
    el.toggleAttribute(SAID, on);
    changed = true;
  }
  return changed;
}

/** Puts the coach's line back as it was. False when none was up. */
export function quietCoach(root: ParentNode): boolean {
  const up = [...root.querySelectorAll(`[data-coach][${SAID}]`)];
  for (const el of up) el.removeAttribute(SAID);
  return up.length > 0;
}

export const coachUp = (root: ParentNode) => (root.querySelector<HTMLElement>(`[data-coach][${SAID}]`)?.dataset.coach as "home" | "away" | undefined) ?? null;
