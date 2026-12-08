"use client";

import { useEffect, useRef } from "react";
import { LeftColumn, TopBar, TranscriptBar } from "@/components/live/Frame";
import { createBoardWriter, type BoardWriter } from "@/components/live/boardWriter";
import { BOARDS } from "@/components/live/layouts";
import { layoutId } from "@/lib/live/layouts";
import { lightStories } from "@/components/live/lightStories";
import { PRACTICE_BOARD, PRACTICE_CALLS, PRACTICE_STORIES, type PracticeCall } from "@/lib/practice/liveTeams";

// =============================================================================
// The real live board (components/live) with the made-up practice teams, for
// the landing page (Jed, Dec 3: basketball, layout A, a new name every few
// seconds with the heard line along the bottom). It's the live screen's own
// frame and board, drawn at 1280x800 (BoardCanvas scales it), and its tiles
// open through the same DOM writer: instantly, nothing animated. It's a
// picture to the visitor: inert, and hidden from screen readers (the spot that
// holds it says what it shows).
// =============================================================================

const { Board, arrange } = BOARDS[layoutId("basketball", "a")];
const noop = () => undefined;
const MIC = { status: "on" as const, graph: null };

/** How long the board rests between names, and how long a tile stays open (ms). */
export const REST_MS = 1600;
export const OPEN_MS = 2800;

/**
 * Writes the heard line into the bar's [data-heard], the name marked. A DOM
 * write, as the voice step does. One span holds it: the line is a flex row,
 * and loose text beside the mark would lose the spaces at its edges.
 */
function writeHeard(bar: HTMLElement | null, call: PracticeCall | null) {
  if (!bar) return;
  bar.replaceChildren();
  if (!call) return;
  const line = document.createElement("span");
  const at = call.heard.indexOf(call.name);
  if (at < 0) line.textContent = call.heard;
  else {
    const mark = document.createElement("mark");
    mark.textContent = call.name;
    line.append(call.heard.slice(0, at), mark, call.heard.slice(at + call.name.length));
  }
  bar.append(line);
}

/** Marks the tile the next name will open (BoardCanvas can frame it before it opens). */
function markNext(root: HTMLElement, playerId: string | null) {
  for (const tile of root.querySelectorAll("[data-next]")) tile.removeAttribute("data-next");
  if (playerId) root.querySelector(`[data-player="${playerId}"]`)?.setAttribute("data-next", "");
}

export function PracticeBoard({
  running = false,
  still = false,
  open,
  calls = PRACTICE_CALLS,
  start = 0,
}: {
  /** Names are said and tiles open, one after another. Paused (as it is) when false. */
  running?: boolean;
  /** Reduced motion: the first call's tile stays open, with its heard line. */
  still?: boolean;
  /** One player's tile always open, no names said (a close-up). */
  open?: string;
  calls?: readonly PracticeCall[];
  /** Which call this board starts with, so two boards on one page don't say the same name together. */
  start?: number;
}) {
  const main = useRef<HTMLDivElement | null>(null);
  /** The transcript bar's [data-heard] line, found once the board is drawn. */
  const bar = useRef<HTMLElement | null>(null);
  const writer = useRef<BoardWriter | null>(null);
  const next = useRef(start % calls.length);
  const phase = useRef<"rest" | "open">("rest");

  useEffect(() => {
    if (!main.current) return;
    // A player's storyline lights while his tile is open, as on the live screen.
    const made = createBoardWriter(main.current, { arrange, onOpenChange: (open) => lightStories(main.current?.closest("[data-live-board]") ?? null, open) });
    writer.current = made;
    bar.current = main.current.closest("[data-live-board]")?.querySelector<HTMLElement>("[data-heard]") ?? null;
    return () => {
      made.destroy();
      writer.current = null;
    };
  }, []);

  // A fixed close-up, or reduced motion's still picture.
  useEffect(() => {
    const w = writer.current;
    if (!w || !main.current) return;
    if (open) {
      w.openPlayer(open);
      return;
    }
    if (still) {
      const call = calls[next.current];
      w.closeAll();
      w.openPlayer(call.playerId);
      writeHeard(bar.current, call);
    }
  }, [open, still, calls]);

  // Names said one after another while running: rest, open, rest, open ...
  useEffect(() => {
    const w = writer.current;
    const root = main.current;
    if (!running || open || still || !w || !root) return;
    let timer = 0;
    const step = () => {
      if (phase.current === "rest") {
        const call = calls[next.current];
        w.openPlayer(call.playerId);
        writeHeard(bar.current, call);
        next.current = (next.current + 1) % calls.length;
        markNext(root, null);
        phase.current = "open";
        timer = window.setTimeout(step, OPEN_MS);
      } else {
        w.closeAll();
        writeHeard(bar.current, null);
        markNext(root, calls[next.current].playerId);
        phase.current = "rest";
        timer = window.setTimeout(step, REST_MS);
      }
    };
    if (phase.current === "rest") markNext(root, calls[next.current].playerId);
    timer = window.setTimeout(step, phase.current === "rest" ? REST_MS : OPEN_MS);
    return () => window.clearTimeout(timer);
  }, [running, open, still, calls]);

  return (
    <div
      data-live-board
      inert
      aria-hidden
      className="grid h-[800px] w-[1280px] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-page text-left text-ink"
    >
      <TopBar
        away={PRACTICE_BOARD.away}
        home={PRACTICE_BOARD.home}
        neutral={false}
        mic={MIC}
        fullScreen={false}
        menuOpen={false}
        onMic={noop}
        onFullScreen={noop}
        onMenu={noop}
        onEnd={noop}
        menuButton={null}
        listening
      />
      <div className="grid min-h-0 grid-cols-[16.75rem_minmax(0,1fr)] gap-2 p-2">
        <LeftColumn teams={[PRACTICE_BOARD.away, PRACTICE_BOARD.home]} stories={PRACTICE_STORIES} />
        {/* A div, not the live screen's <main>: the landing page has its own, and several boards. */}
        <div ref={main} className="min-h-0 min-w-0">
          <Board away={PRACTICE_BOARD.away} home={PRACTICE_BOARD.home} />
        </div>
      </div>
      <TranscriptBar error={null} micOn />
    </div>
  );
}
