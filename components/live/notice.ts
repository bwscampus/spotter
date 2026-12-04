// =============================================================================
// "Not hearing anything" in the transcript bar (SPEC: 75 seconds; Jed, Dec 3).
// Plain DOM, as the voice step writes: the notice takes the heard line's place
// and gives it back. What it last wrote is what it says is showing, so the
// screen never thinks the notice is gone while it's still up (it once stuck
// after Deepgram reconnected).
// =============================================================================

export interface Notice {
  /** Is the notice on screen? */
  readonly shown: boolean;
  /** Shows the notice in place of the heard line, or the heard line again. */
  set(on: boolean): void;
}

/** The notice in the transcript bar under `root` (the live board, or the document). */
export function createNotice(root: () => ParentNode | null): Notice {
  let shown = false;
  return {
    get shown() {
      return shown;
    },
    set(on) {
      shown = on;
      const bar = root()?.querySelector<HTMLElement>("[data-live-board] footer");
      const heard = bar?.querySelector<HTMLElement>("[data-heard]");
      const note = bar?.querySelector<HTMLElement>("[data-not-hearing]");
      if (heard) heard.hidden = on;
      if (note) note.hidden = !on;
    },
  };
}
