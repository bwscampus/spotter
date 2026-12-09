"use client";

import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import { LeftColumn, TopBar, TranscriptBar } from "@/components/live/Frame";
import { createBoardWriter } from "@/components/live/boardWriter";
import { attachCheckOff } from "@/components/live/checkOff";
import { lightStories } from "@/components/live/lightStories";
import { BOARDS } from "@/components/live/layouts";
import type { BoardProps } from "@/components/live/parts";
import { layoutId } from "@/lib/live/layouts";
import { PRACTICE_BOARD, PRACTICE_STORIES } from "@/lib/practice/liveTeams";

// A live screen with the made-up practice teams for the mockups (Dec 6): the
// real frame and board, tiles that open on a click, nothing heard or saved.

const noop = () => undefined;
const BoxBoard = BOARDS[layoutId("basketball", "a")];

export function MockLive({
  Board = BoxBoard.Board,
  arrange = BoxBoard.arrange,
  micOn = false,
  side = true,
  heard,
  note,
  before,
  endLabel,
  onEnd = noop,
  open,
  children,
}: {
  Board?: ComponentType<BoardProps>;
  arrange?: (root: HTMLElement) => void;
  micOn?: boolean;
  /** The left column; off for a sheet with its own storylines box. */
  side?: boolean;
  /** A heard line along the bottom, the name marked. */
  heard?: { line: string; name: string };
  note?: string;
  before?: ReactNode;
  endLabel?: string;
  onEnd?: () => void;
  /** A player's tile open at the start. */
  open?: string;
  /** Drawn over the board (the mic screen). */
  children?: ReactNode;
}) {
  const main = useRef<HTMLElement | null>(null);
  const [on, setOn] = useState(micOn);
  useEffect(() => {
    const root = main.current;
    if (!root) return;
    const writer = createBoardWriter(root, { arrange, onOpenChange: (ids) => lightStories(root.closest("[data-live-board]"), ids) });
    if (open) writer.openPlayer(open);
    return () => writer.destroy();
  }, [arrange, open]);
  // Click a storyline, or a fact or stat on an open tile, to check it off (Jed, Dec 8).
  useEffect(() => {
    const board = main.current?.closest<HTMLElement>("[data-live-board]");
    if (!board) return;
    const checks = attachCheckOff(board);
    return () => checks.destroy();
  }, []);
  useEffect(() => {
    const bar = main.current?.closest("[data-live-board]")?.querySelector<HTMLElement>("[data-heard]");
    if (!bar || !heard) return;
    const at = heard.line.indexOf(heard.name);
    const line = document.createElement("span");
    const mark = document.createElement("mark");
    mark.textContent = heard.name;
    line.append(heard.line.slice(0, at), mark, heard.line.slice(at + heard.name.length));
    bar.replaceChildren(line);
  }, [heard, on]);

  return (
    <div data-live-board className="relative grid h-dvh w-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-page text-ink">
      <TopBar
        away={PRACTICE_BOARD.away}
        home={PRACTICE_BOARD.home}
        neutral={false}
        mic={{ status: on ? "on" : "off", graph: null }}
        listening={on}
        fullScreen={false}
        menuOpen={false}
        onMic={() => setOn((v) => !v)}
        onFullScreen={noop}
        onMenu={noop}
        onEnd={onEnd}
        endLabel={endLabel}
        menuButton={null}
        before={before}
      />
      <div className={side ? "grid min-h-0 grid-cols-[16.75rem_minmax(0,1fr)] gap-2 p-2 min-[1400px]:grid-cols-[18rem_minmax(0,1fr)]" : "grid min-h-0 p-2"}>
        {side ? <LeftColumn teams={[PRACTICE_BOARD.away, PRACTICE_BOARD.home]} stories={PRACTICE_STORIES} /> : null}
        <main ref={main} className="min-h-0 min-w-0" aria-label="Board">
          <Board away={PRACTICE_BOARD.away} home={PRACTICE_BOARD.home} />
        </main>
      </div>
      <TranscriptBar error={null} micOn={on} note={note} />
      {children}
    </div>
  );
}
