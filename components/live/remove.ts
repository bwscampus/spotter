// =============================================================================
// Taking a player or a storyline off the board with a double click (Jed, Dec
// 30). One listener on the live board, and it's what the first click landed on
// that goes: that click may have opened a tile and moved everything under the
// pointer. A double click on an open player's facts and numbers, or on a ×,
// takes nobody off: those are checked off and closed. Delete does the same for
// a player's box that has the focus. The screen draws the change and offers
// Undo (./Undo.tsx); nothing here is on the voice path.
//
// The browser's own "dblclick" can't be used: it names what is under the second
// click, which the first one may have just moved there.
// =============================================================================

/** TUNING: how close together two clicks are one double click, in ms and px. */
export const APART_MS = 450;
const APART_PX = 8;

export type Removed = { kind: "player"; id: string } | { kind: "story"; key: string };

/** What a click is on, or null when a double click there means nothing. */
function subjectOf(target: Element | null, root: HTMLElement): Removed | null {
  if (!target || target.closest("[data-close], [data-grip], [data-schedule], [data-schedule-panel], dialog, [role='menu']")) return null;
  const story = target.closest<HTMLElement>("[data-story-key]");
  if (story) return { kind: "story", key: story.dataset.storyKey! };
  // Someone's name in a list by number: the player it opens.
  const opens = target.closest<HTMLElement>("[data-opens]")?.dataset.opens;
  const tile = opens ? root.querySelector<HTMLElement>(`[data-tile="${CSS.escape(opens)}"]`) : target.closest<HTMLElement>("[data-tile]");
  if (!tile?.dataset.player || target.closest("[data-face='open'] [data-check]")) return null;
  return { kind: "player", id: tile.dataset.player };
}

/** `openNow` is asked at the first click, which may open a tile and close the oldest one for it: `wereOpen` is who was open before that. */
export function attachRemove(root: HTMLElement, onRemove: (what: Removed, wereOpen: string[]) => void, openNow: () => string[] = () => []): () => void {
  let first: { at: number; x: number; y: number; what: Removed | null; open: string[] } | null = null;
  const onClick = (event: MouseEvent) => {
    // A key's click (Enter on a box) is never half of a double click.
    if (event.detail === 0 || event.button !== 0) return;
    const before = first;
    const target = event.target as Element | null;
    first = { at: event.timeStamp, x: event.clientX, y: event.clientY, what: subjectOf(target, root), open: openNow() };
    if (!before?.what || event.timeStamp - before.at > APART_MS || Math.hypot(event.clientX - before.x, event.clientY - before.y) > APART_PX) return;
    // Pressing × right after a box opened under the pointer closes it.
    if (target?.closest("[data-close]")) return;
    first = null;
    // A storyline's second click goes through, so it isn't left checked off if it comes back. A player's would open or check something else.
    if (before.what.kind === "player") {
      event.stopPropagation();
      event.preventDefault();
      return onRemove(before.what, before.open);
    }
    const what = before.what;
    // After every listener has had the click: a microtask would come before checkOff.ts hears it.
    window.setTimeout(() => onRemove(what, []), 0);
  };
  const onKey = (event: KeyboardEvent) => {
    if ((event.key !== "Delete" && event.key !== "Backspace") || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
    const tile = (event.target as Element | null)?.closest<HTMLElement>("[data-tile]");
    if (!tile?.dataset.player) return;
    event.preventDefault();
    onRemove({ kind: "player", id: tile.dataset.player }, []);
  };
  root.addEventListener("click", onClick, true);
  root.addEventListener("keydown", onKey);
  return () => {
    root.removeEventListener("click", onClick, true);
    root.removeEventListener("keydown", onKey);
  };
}
