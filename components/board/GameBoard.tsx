"use client";

import { useImperativeHandle, useLayoutEffect, useMemo, useRef, type ReactNode, type Ref } from "react";
import type { AlertAction, BoardAlert } from "@/lib/board/alerts";
import { buildLayout } from "@/lib/board/layout";
import type { BoardPlayer, BoardStory, BoardTeam, Seat, Side, TemplateId } from "@/lib/board/types";
import type { CardView } from "@/lib/booth/wire";
import type { ScheduleGame } from "@/lib/schedule/types";
import { AlertStrip } from "./AlertStrip";
import { BoardHalves } from "./BoardHalves";
import { NotesPanel, RosterPanel, SchedulePanel } from "./BoardPanels";
import { BoardTopBar, type BoardStatus, type BoardTab } from "./BoardTopBar";
import { BoardWriter } from "./boardWriter";
import type { RestOrder } from "./LBox";
import { PracticeRail, type PracticeName } from "./PracticeRail";
import { StorylineRail } from "./StorylineRail";

// =============================================================================
// The live board (design: GameBoard): the top bar, one alert strip, the
// storylines rail, and every player's box, for every sport and template.
//
// It is drawn once from plain data. After that, opening and closing boxes is
// the writer's job (boardWriter.ts), through the handle below, with no React
// render at all. The live screen, practice and the website demo all drive the
// same board through that handle; none of them is known to it.
//
// NOTHING INSIDE THE BOARD ANIMATES (docs/SPEC.md section 7). No transition,
// no animation, no pulse. e2e/board.spec.ts checks every element.
// =============================================================================

/** The base font size before an announcer calibrates (docs/DESIGN_HANDOFF.md). Nothing on the live board is smaller. */
export const DEFAULT_FS = 18;
export const MIN_FS = 18;

/** How the outside world opens and closes boxes. Keys are board keys (lib/board/boardPlayer.ts). */
export interface BoardHandle {
  /** HOT PATH. The open boxes, newest first, how each reads, and who a voice just named. */
  show(keys: readonly string[], views: ReadonlyMap<string, CardView>, named: readonly string[]): void;
  /** HOT PATH. One open box changes which stat line leads. */
  turn(key: string, view: CardView): void;
  /** Tab or the Flip possession button. */
  flip(): void;
  /** True when this board has a possession to flip (football with positions). */
  canFlip(): boolean;
  /** "Closed #22 CASTELLANO…" at the bottom of the board. */
  toastClosed(key: string): void;
  clearToast(): void;
  /** A tap on a practice name ticks it. */
  practise(key: string): void;
}

export interface PracticeProps {
  names: readonly PracticeName[];
  nextHref: string;
  nextLabel: string;
  tip?: ReactNode;
}

export interface GameBoardProps {
  ref?: Ref<BoardHandle>;
  players: readonly BoardPlayer[];
  teams: Record<Side, BoardTeam>;
  sport: string | null;
  template?: TemplateId | null;
  seat?: Seat;
  /**
   * The base font size in px, from calibration. "inherit" is for the website
   * demo only: the board takes the size of the box it sits in, which may be
   * under the live board's 18px floor because nobody calls a game from it.
   */
  fs?: number | "inherit";
  order?: RestOrder;
  /** Court sports: which side of the screen the home team is on. */
  homeSide?: "left" | "right";
  stories?: readonly BoardStory[];
  schedules: Record<Side, readonly ScheduleGame[]>;
  practice?: PracticeProps;
  title: string;
  status: BoardStatus;
  /** The mic is on or starting. */
  listening: boolean;
  listenDisabled?: boolean;
  onListen: () => void;
  tab: BoardTab;
  onTab: (tab: BoardTab) => void;
  alert: BoardAlert | null;
  onAlertAction: (action: AlertAction) => void;
  onHideAlert: (alert: BoardAlert) => void;
  isFullScreen: boolean;
  onFullScreen: () => void;
  onEndGame?: () => void;
  ending?: boolean;
  /** The Game menu. Leave all three out (the website demo does) and the button isn't drawn. */
  menuOpen?: boolean;
  onMenuOpen?: (open: boolean) => void;
  menu?: ReactNode;
  /** A box or a chip was tapped. */
  onPick: (key: string) => void;
  /** The newest box's "X Wrong player" button. */
  onCloseNewest: () => void;
  /** The thin line at the bottom: the last words heard. */
  footer?: ReactNode;
}

export function GameBoard({
  ref,
  players,
  teams,
  sport,
  template = null,
  seat = "pbp",
  fs = DEFAULT_FS,
  order = "pronunciation-first",
  homeSide = "right",
  stories = [],
  schedules,
  practice,
  title,
  status,
  listening,
  listenDisabled = false,
  onListen,
  tab,
  onTab,
  alert,
  onAlertAction,
  onHideAlert,
  isFullScreen,
  onFullScreen,
  onEndGame,
  ending,
  menuOpen,
  onMenuOpen,
  menu,
  onPick,
  onCloseNewest,
  footer,
}: GameBoardProps) {
  const root = useRef<HTMLDivElement>(null);
  const writer = useRef<BoardWriter | null>(null);
  const practiceNames = practice?.names;

  const layout = useMemo(() => buildLayout(sport, template, players, { homeSide }), [sport, template, players, homeSide]);
  const byKey = useMemo(() => new Map(players.map((player) => [player.key, player])), [players]);

  // The writer finds every box once the board is drawn, and again whenever the
  // board is drawn differently (a roster refresh, another template, a new
  // size). What was open stays open, and the ball stays where it was.
  useLayoutEffect(() => {
    if (!root.current) return;
    const before = writer.current;
    const first = layout.layers[0].poss;
    const possession = first === "all" ? "all" : (before && before.possessionNow() !== "all" ? before.possessionNow() : first);
    const next = new BoardWriter(root.current, {
      possession,
      lastNames: new Map(players.map((player) => [player.key, player.last])),
      labels: new Map(players.map((player) => [player.key, `#${player.no} ${player.last.toUpperCase()}`])),
    });
    if (before) {
      const open = before.openNow().filter((key) => byKey.has(key));
      const views = before.viewsNow();
      // The old writer closes what it opened, then the new one opens the same players again.
      before.show([], new Map(), []);
      // Its toast goes with it: nothing would be left to take it down.
      before.clearToast();
      next.show(open, views, []);
    }
    writer.current = next;
    return () => next.stop();
    // `practiceNames` rather than `practice`: a caller may pass a new object every render.
  }, [layout, players, byKey, seat, order, fs, practiceNames]);

  useImperativeHandle(
    ref,
    () => ({
      show: (keys, views, named) => writer.current?.show(keys, views, named),
      turn: (key, view) => writer.current?.turn(key, view),
      flip: () => writer.current?.flip(),
      canFlip: () => writer.current !== null && writer.current.possessionNow() !== "all",
      toastClosed: (key) => writer.current?.toastClosed(key),
      clearToast: () => writer.current?.clearToast(),
      practise: (key) => writer.current?.practise(key),
    }),
    [],
  );

  const size = fs === "inherit" ? undefined : Math.max(MIN_FS, fs);
  // Practice swaps the storylines for its list of names, a little wider.
  const railWidth = practice ? "24%" : "22%";

  return (
    <div
      ref={root}
      data-testid="game-board"
      className="relative box-border flex h-full w-full flex-col overflow-hidden bg-white font-sb-board text-sb-board"
      style={{ fontSize: size }}
    >
      <BoardTopBar
        status={status}
        title={title}
        practice={practice !== undefined}
        tab={tab}
        onTab={onTab}
        canFlip={layout.canFlip}
        onFlip={() => writer.current?.flip()}
        listening={listening}
        listenDisabled={listenDisabled}
        onListen={onListen}
        isFullScreen={isFullScreen}
        onFullScreen={onFullScreen}
        onEndGame={onEndGame}
        ending={ending}
        menuOpen={menuOpen}
        onMenuOpen={onMenuOpen}
        menu={menu}
      />
      <AlertStrip alert={alert} onAction={onAlertAction} onHide={onHideAlert} />

      {/* All four tabs stay drawn, and three are hidden: the writer's boxes must never go away. */}
      <div
        role="tabpanel"
        id="board-panel-board"
        aria-labelledby="board-tab-board"
        hidden={tab !== "board"}
        className="grid min-h-0 flex-1 gap-[.5em] overflow-auto p-[.5em]"
        style={{ gridTemplateColumns: `${railWidth} minmax(0, 1fr)` }}
      >
        {practice ? (
          <PracticeRail
            names={practice.names}
            nextHref={practice.nextHref}
            nextLabel={practice.nextLabel}
            tip={practice.tip}
            onTap={onPick}
            onReset={() => writer.current?.resetPractice()}
          />
        ) : (
          <StorylineRail stories={stories} teams={teams} />
        )}
        <div className="relative min-h-0 min-w-0">
          <BoardHalves layout={layout} players={byKey} teams={teams} starters={layout.starters} seat={seat} order={order} onPick={onPick} onClose={onCloseNewest} />
        </div>
      </div>
      {tab === "roster" && (
        <div role="tabpanel" id="board-panel-roster" aria-labelledby="board-tab-roster" className="flex min-h-0 flex-1">
          <RosterPanel players={players} teams={teams} />
        </div>
      )}
      {tab === "schedule" && (
        <div role="tabpanel" id="board-panel-schedule" aria-labelledby="board-tab-schedule" className="flex min-h-0 flex-1">
          <SchedulePanel schedules={schedules} teams={teams} />
        </div>
      )}
      {tab === "notes" && (
        <div role="tabpanel" id="board-panel-notes" aria-labelledby="board-tab-notes" className="flex min-h-0 flex-1">
          <NotesPanel stories={stories} players={players} teams={teams} />
        </div>
      )}

      {footer && <div className="flex min-h-[1.8em] flex-none items-center border-t border-sb-rule px-[.7em] text-[1em]">{footer}</div>}

      {/* The board's own toast, bottom center. The writer fills and shows it. */}
      <div
        data-toast=""
        role="status"
        hidden
        className="absolute bottom-[3em] left-1/2 z-[200] flex -translate-x-1/2 items-center gap-[.6em] bg-sb-ink px-[.9em] py-[.6em] whitespace-nowrap text-white shadow-[.3em_.3em_0_var(--color-sb-stamp)]"
      >
        <kbd className="border border-white px-[.35em] font-sb-mono text-[1em] font-bold">X</kbd>
        <span data-toast-text="" />
      </div>
    </div>
  );
}
