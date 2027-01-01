import { ID } from "./items";

// =============================================================================
// The one list of what is gray on this board (Jed, Jan 1): clicks and voice
// share it. It remembers which grays came from voice, because only those go to
// a booth partner, and what was clicked back, because a partner's catch-up
// must never gray it again. Short ids only (items.ts), in memory; the live
// screen keeps it in the browser after paint.
// =============================================================================

export type Saved = {
  click: string[];
  voice: string[];
  /** Said, but not gray here: this board's switch was off, or a click brought it back. Still told to a partner who joins, whose board has its own clicks. */
  off: string[];
  /** Brought back with a click. */
  back: string[];
};

/** TUNING, in ms: a booth hears itself on both laptops, so the same words can arrive from the partner's a moment after this one's were clicked back. */
const ECHO = 5_000;

export interface Grays {
  ids(): string[];
  has(id: string): boolean;
  /** A click: gray, or back. True when it's gray now. */
  click(id: string, now: number): boolean;
  /** This laptop's announcer said these. `on`: this board's switch. True when the board changed. */
  said(ids: readonly string[], how: { on: boolean; now: number }): boolean;
  /** A partner's laptop heard these. `past`: its whole list, sent when somebody joins or reconnects. */
  partner(ids: readonly string[], how: { on: boolean; past: boolean; now: number }): boolean;
  /** Everything said so far, for a partner who joins. What was clicked isn't in it. */
  toSend(): string[];
  saved(): Saved;
}

export function createGrays(from?: Saved | null): Grays {
  const click = new Set(from?.click);
  const voice = new Set(from?.voice);
  const off = new Set(from?.off);
  const back = new Set(from?.back);
  const backAt = new Map<string, number>();
  const has = (id: string) => click.has(id) || voice.has(id);

  const hear = (id: string, on: boolean): boolean => {
    if (!on) {
      if (!voice.has(id)) off.add(id);
      return false;
    }
    const changed = !has(id);
    off.delete(id);
    back.delete(id);
    voice.add(id);
    return changed;
  };

  return {
    ids: () => [...new Set([...click, ...voice])],
    has,
    click(id, now) {
      if (has(id)) {
        click.delete(id);
        if (voice.delete(id)) off.add(id);
        back.add(id);
        backAt.set(id, now);
        return false;
      }
      click.add(id);
      back.delete(id);
      return true;
    },
    said: (ids, { on }) => ids.map((id) => hear(id, on)).some(Boolean),
    partner: (ids, { on, past, now }) =>
      ids
        .filter((id) => ID.test(id))
        .filter((id) => (past ? !voice.has(id) && !off.has(id) && !back.has(id) : now - (backAt.get(id) ?? -Infinity) > ECHO))
        .map((id) => hear(id, on))
        .some(Boolean),
    toSend: () => [...voice, ...off],
    saved: () => ({ click: [...click], voice: [...voice], off: [...off], back: [...back] }),
  };
}
