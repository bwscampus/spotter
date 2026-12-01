// =============================================================================
// Football's automatic possession flip (Jed, Nov 30): the board flips after
// three names in a row that aren't on either unit showing. One stray name, a
// punter or a wrong match, never flips it. The first two such players open as
// pop-ups in the board's top-right corner.
// =============================================================================

/** How many names in a row, none of them on the units showing, flip the board. */
export const FLIP_AFTER = 3;

export interface FlipCount {
  /** Names in a row so far that were not on the units showing. */
  streak: number;
  /** True when this name is the one that flips the board. The streak then starts again. */
  flip: boolean;
}

/** Counts one newly named player. `showing`: he has a box or a chip on the board as it is now. */
export function countNamed(streak: number, showing: boolean): FlipCount {
  if (showing) return { streak: 0, flip: false };
  const next = streak + 1;
  return next >= FLIP_AFTER ? { streak: 0, flip: true } : { streak: next, flip: false };
}
