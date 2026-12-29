import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { POLL_MS, type LiveView } from "@/lib/live/stats/view";
import { forgetTiles } from "./yours/arrange";
import { fitNumbers, writeNumbers } from "./liveNumbers";

// The live board's own timer for the feed's numbers (Jed, Dec 29): asks our
// server every 10 seconds while the tab can be seen, and says each second how
// old they are. A failure keeps the last numbers, with their age.

// Date.now(), not performance.now(): that one can stop while a laptop sleeps, and old numbers would read as new.

export function useLiveNumbers(
  gameId: string | null,
  names: { home: string; away: string },
  board: RefObject<HTMLElement | null>,
  arrange?: (root: HTMLElement) => void,
) {
  const last = useRef<{ view: LiveView | null; at: number; lost: boolean }>({ view: null, at: 0, lost: false });
  const draw = () => {
    const root = board.current?.closest<HTMLElement>("[data-live-board]");
    if (!root || !board.current) return;
    const { view, at, lost } = last.current;
    const changed = writeNumbers(root, { view, since: at ? Math.max(0, Date.now() - at) : 0, lost, names });
    forgetTiles(changed);
    if (changed.some((tile) => tile.hasAttribute("data-open"))) arrange?.(board.current);
    fitNumbers(board.current);
  };
  const latest = useRef(draw);
  // A board drawn again (Boxes to Rows, another layout) has empty lines: filled before it's seen.
  useLayoutEffect(() => {
    latest.current = draw;
    if (gameId) draw();
  });

  useEffect(() => {
    if (!gameId) return;
    last.current = { view: null, at: 0, lost: false };
    let stopped = false;
    let asking = false;
    const ask = async () => {
      if (asking || document.visibilityState !== "visible") return;
      asking = true;
      try {
        const response = await fetch(`/api/games/${encodeURIComponent(gameId)}/live-stats`, { cache: "no-store", signal: AbortSignal.timeout(9_000) });
        const answer = (await response.json()) as { ok: boolean; view?: LiveView };
        if (!answer.ok || !answer.view) throw new Error("no view");
        const had = last.current.view;
        // Nothing readable right now: the last numbers stay, getting older. Another game's address takes them off.
        if (answer.view.state === "none" && !answer.view.why.startsWith("other_") && had?.state === "ok") last.current.lost = true;
        else last.current = { view: answer.view, at: Date.now(), lost: false };
      } catch {
        last.current.lost = true;
      }
      asking = false;
      if (!stopped) latest.current();
    };
    void ask();
    const poll = window.setInterval(() => void ask(), POLL_MS);
    const tick = window.setInterval(() => latest.current(), 1000);
    const seen = () => void ask();
    document.addEventListener("visibilitychange", seen);
    return () => {
      stopped = true;
      window.clearInterval(poll);
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", seen);
    };
  }, [gameId]);
}
