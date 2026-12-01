"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Tabs } from "@/components/ds/Tabs";

// =============================================================================
// The board's slim top bar (design: GameBoard): whether it is listening, the
// game, the four tabs, Flip possession (football), Start or Stop listening,
// and Full screen. Jed added two things the design has no place for (Nov 30):
// an End game button, and one Game menu holding the mic, the booth and
// Refresh rosters.
// =============================================================================

export type BoardStatus = "listening" | "idle" | "reconnecting";
export type BoardTab = "board" | "roster" | "schedule" | "notes";

export const BOARD_TABS: ReadonlyArray<{ id: BoardTab; label: string }> = [
  { id: "board", label: "Board" },
  { id: "roster", label: "Roster" },
  { id: "schedule", label: "Schedule" },
  { id: "notes", label: "Notes" },
];

const STATUS: Record<BoardStatus, { dot: string; text: string }> = {
  listening: { dot: "bg-sb-dot-live", text: "Listening" },
  idle: { dot: "bg-sb-dot-off", text: "Not listening" },
  reconnecting: { dot: "bg-sb-dot-wait", text: "Reconnecting" },
};

const BAR_BUTTON =
  "inline-flex min-h-[max(2.45em,var(--board-target,44px))] flex-none cursor-pointer items-center gap-[.4em] border border-sb-ink bg-white px-[.55em] font-sb-board text-[1em] font-semibold whitespace-nowrap text-sb-board disabled:cursor-not-allowed disabled:text-sb-ink-3";

const BOARD_TAB =
  "inline-flex min-h-[max(2.45em,var(--board-target,44px))] cursor-pointer items-center border-0 border-b-[.2em] border-solid bg-transparent px-[.5em] font-sb-board text-[1em] font-medium text-sb-board aria-selected:font-bold";

/** One button that opens a panel under it. Esc or a click anywhere else closes it. */
export function BoardMenu({ label, open, onOpenChange, children }: { label: string; open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) onOpenChange(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpenChange]);

  return (
    <div ref={wrap} className="relative">
      <button type="button" aria-expanded={open} aria-haspopup="true" onClick={() => onOpenChange(!open)} className={BAR_BUTTON}>
        {label}
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="absolute top-full right-0 z-[300] mt-[.3em] flex w-[24em] max-w-[90vw] flex-col gap-[.9em] border-2 border-sb-ink bg-white p-[.8em] shadow-[.3em_.3em_0_var(--color-sb-ink)]">
          {children}
        </div>
      )}
    </div>
  );
}

export function BoardTopBar({
  status,
  title,
  practice,
  tab,
  onTab,
  canFlip,
  onFlip,
  listening,
  listenDisabled,
  onListen,
  isFullScreen,
  onFullScreen,
  onEndGame,
  ending,
  menuOpen,
  onMenuOpen,
  menu,
}: {
  status: BoardStatus;
  title: string;
  practice: boolean;
  tab: BoardTab;
  onTab: (tab: BoardTab) => void;
  canFlip: boolean;
  onFlip: () => void;
  /** The mic is on, or starting. Decides the button's words. */
  listening: boolean;
  listenDisabled: boolean;
  onListen: () => void;
  isFullScreen: boolean;
  onFullScreen: () => void;
  /** Leave it out in practice, where there is no game to end. */
  onEndGame?: () => void;
  ending?: boolean;
  menuOpen?: boolean;
  onMenuOpen?: (open: boolean) => void;
  /** What the Game menu holds. Built by the live screen. Left out, there is no Game button. */
  menu?: ReactNode;
}) {
  const look = STATUS[status];
  return (
    // One row, always. If it runs out of room the game's title is what shortens, never the controls.
    <div className="flex min-h-[2.9em] flex-none items-center gap-[.5em] border-b-2 border-sb-ink bg-white px-[.6em]">
      <span role="status" data-testid="board-status" className="flex flex-none items-center gap-[.4em] font-bold whitespace-nowrap">
        <span aria-hidden="true" className={`h-[.7em] w-[.7em] rounded-full ${look.dot}`} />
        {look.text}
      </span>
      <span title={title} className="min-w-0 flex-shrink truncate font-sb-cond text-[1.1em] leading-[1.1] font-bold">
        {title}
      </span>
      {practice && <span className="bg-sb-stamp px-[.45em] py-[.2em] font-sb-mono text-[1em] leading-none font-bold text-white">PRACTICE</span>}
      <div className="flex-none">
        <Tabs label="Board views" idBase="board" tabs={BOARD_TABS} value={tab} onChange={onTab} tabClass={BOARD_TAB} />
      </div>
      <span className="min-w-0 flex-1" />
      {canFlip && (
        <button type="button" onClick={onFlip} className={BAR_BUTTON}>
          Flip possession
          <kbd className="border border-sb-ink px-[.3em] font-sb-mono text-[1em] font-bold">Tab</kbd>
        </button>
      )}
      <button
        type="button"
        aria-pressed={listening}
        disabled={listenDisabled}
        onClick={onListen}
        className={`inline-flex min-h-[max(2.45em,var(--board-target,44px))] flex-none cursor-pointer items-center gap-[.4em] border-0 px-[.6em] font-sb-board text-[1em] font-semibold whitespace-nowrap text-white disabled:cursor-not-allowed disabled:bg-sb-ink-3 ${listening ? "bg-sb-ink" : "bg-sb-stamp"}`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
        </svg>
        {listening ? "Stop listening" : "Start listening"}
      </button>
      <button
        type="button"
        aria-pressed={isFullScreen}
        onClick={onFullScreen}
        className={`inline-flex min-h-[max(2.45em,var(--board-target,44px))] flex-none cursor-pointer items-center gap-[.4em] border-2 border-sb-ink px-[.6em] font-sb-board text-[1em] font-bold whitespace-nowrap text-sb-ink ${isFullScreen ? "bg-white" : "bg-sb-highlighter"}`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" aria-hidden="true">
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
        </svg>
        {isFullScreen ? "Exit full screen" : "Full screen"}
      </button>
      {menu !== undefined && onMenuOpen && (
        <BoardMenu label="Game" open={menuOpen === true} onOpenChange={onMenuOpen}>
          {menu}
        </BoardMenu>
      )}
      {onEndGame && (
        <button type="button" disabled={ending} onClick={onEndGame} className={BAR_BUTTON}>
          {ending ? "Ending…" : "End game"}
        </button>
      )}
    </div>
  );
}

/** Tracks the browser's full screen state, and whether this board was ever in it (for "You left full screen"). */
export function useFullScreen() {
  const [isFull, setIsFull] = useState(false);
  const [left, setLeft] = useState(false);
  const wasFull = useRef(false);

  useEffect(() => {
    const onChange = () => {
      const now = document.fullscreenElement !== null;
      setIsFull(now);
      if (now) {
        wasFull.current = true;
        setLeft(false);
      } else if (wasFull.current) {
        setLeft(true);
      }
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const enter = () => {
    // Refused when the browser wants a click first, or forbids it: the board works the same in a tab.
    void document.documentElement.requestFullscreen?.().catch(() => {});
  };
  const exit = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  };
  return { isFull, leftFullScreen: left, forgetLeft: () => setLeft(false), enter, exit, toggle: () => (document.fullscreenElement ? exit() : enter()) };
}
