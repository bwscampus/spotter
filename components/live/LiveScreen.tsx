"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ds/Button";
import { useMicrophone } from "@/lib/audio/useMicrophone";
import { useWakeLock } from "@/lib/audio/useWakeLock";
import { layoutId, layoutsFor, type LayoutKey } from "@/lib/live/layouts";
import { SPORTS } from "@/lib/onboarding";
import type { LiveGame } from "@/lib/server/repo/live";
import { cn } from "@/lib/utils";
import { createBoardWriter, type BoardWriter } from "./boardWriter";
import { bordered, LeftColumn, MoreMenu, TopBar, TranscriptBar } from "./Frame";
import { LayoutPicker } from "./LayoutPicker";
import { BOARDS } from "./layouts";

// =============================================================================
// The live screen (Phase 5, Jed, Dec 3), without voice yet. Everything is
// here when it first shows and appears instantly: no animation, no transition
// (globals.css switches them off inside [data-live-board]). Every tile opens
// on a click or tap (boardWriter.ts), so the board works without a mic. The
// screen stays awake while it's open (TECH_RULES rule 8). Full screen uses the
// browser's own, and leaving it leaves the board working.
// =============================================================================

const noSubscribe = () => () => undefined;

type EndResult = { ok: true; goTo: string } | { ok: false; message: string };

export function LiveScreen({
  game,
  endGame,
  rememberLayout,
}: {
  game: LiveGame;
  endGame: (gameId: string) => Promise<EndResult>;
  rememberLayout: (sport: string, key: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const layouts = layoutsFor(game.sport);
  const [layout, setLayout] = useState<LayoutKey | null>(game.layout);
  const pick = useCallback(
    (key: LayoutKey) => {
      setLayout(key);
      // The board switches either way; only the next game's starting board needs the save.
      void rememberLayout(game.sport, key).catch(() => false);
    },
    [game.sport, rememberLayout],
  );

  const wake = useWakeLock(true);
  // The server has no navigator, so the hook reads "unsupported" there: the note waits for the browser's own answer.
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);

  if (!layout) {
    const label = SPORTS.find((s) => s.code === game.sport)?.label ?? "Game";
    return <LayoutPicker sportLabel={label} layouts={layouts} onPick={pick} />;
  }
  return <Live game={game} layout={layout} onLayout={pick} endGame={endGame} refresh={router.refresh} maySleep={inBrowser && (wake === "unsupported" || wake === "denied")} />;
}

function Live({
  game,
  layout,
  onLayout,
  endGame,
  refresh,
  maySleep,
}: {
  game: LiveGame;
  layout: LayoutKey;
  onLayout: (key: LayoutKey) => void;
  endGame: (gameId: string) => Promise<EndResult>;
  refresh: () => void;
  maySleep: boolean;
}) {
  const mic = useMicrophone();
  const { Board, arrange } = BOARDS[layoutId(game.sport, layout)];

  // The board's DOM writer: made once per board drawn, kept for the voice step.
  const boardRoot = useRef<HTMLElement | null>(null);
  const writer = useRef<BoardWriter | null>(null);
  useEffect(() => {
    if (!boardRoot.current) return;
    const made = createBoardWriter(boardRoot.current, { arrange });
    writer.current = made;
    return () => {
      made.closeAll();
      made.destroy();
      writer.current = null;
    };
  }, [arrange, layout]);

  // Esc closes the newest open tile, unless a menu or the End check has it.
  const ending = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || ending.current?.open) return;
      writer.current?.closeNewest();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Full screen: the browser's own. Leaving it (Esc, or the browser's bar) keeps the board as it is.
  const [fullScreen, setFullScreen] = useState(false);
  useEffect(() => {
    const onChange = () => setFullScreen(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFullScreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

  const [menu, setMenu] = useState(false);
  const menuButton = useRef<HTMLButtonElement | null>(null);
  const closeMenu = useCallback(() => setMenu(false), []);

  const refreshInfo = () => {
    // New rosters and stats come in whole; open tiles close first so none shows old numbers.
    writer.current?.closeAll();
    refresh();
  };

  const [endError, setEndError] = useState<string | null>(null);
  const [endingNow, setEndingNow] = useState(false);
  const confirmEnd = async () => {
    setEndingNow(true);
    setEndError(null);
    try {
      const result = await endGame(game.id);
      if (result.ok) {
        if (mic.status === "on" || mic.status === "starting") mic.toggle();
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
        window.location.replace(result.goTo);
        return;
      }
      setEndError(result.message);
    } catch {
      setEndError("The game didn't end. Check your connection and try again.");
    }
    setEndingNow(false);
  };

  return (
    <div data-live-board className="relative grid h-dvh w-full grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-page text-ink">
      <TopBar
        away={game.away}
        home={game.home}
        neutral={game.neutral}
        mic={{ status: mic.status, graph: mic.graph }}
        fullScreen={fullScreen}
        menuOpen={menu}
        onMic={mic.toggle}
        onFullScreen={toggleFullScreen}
        onMenu={() => setMenu((open) => !open)}
        onEnd={() => {
          setEndError(null);
          ending.current?.showModal();
        }}
        menuButton={menuButton}
      />
      <div className="grid min-h-0 grid-cols-[16.75rem_minmax(0,1fr)] gap-2 p-2 min-[1400px]:grid-cols-[18rem_minmax(0,1fr)]">
        <LeftColumn teams={[game.away, game.home]} />
        <main
          ref={(el) => {
            boardRoot.current = el;
          }}
          className="min-h-0 min-w-0"
          aria-label="Board"
        >
          <Board key={layout} away={game.away} home={game.home} />
        </main>
      </div>
      <TranscriptBar error={mic.status === "error" ? mic.error : null} maySleep={maySleep} />
      {menu ? (
        <MoreMenu
          devices={mic.devices}
          labelsHidden={mic.labelsHidden}
          deviceId={mic.deviceId}
          onDevice={mic.selectDevice}
          onRefresh={refreshInfo}
          layouts={layoutsFor(game.sport)}
          layout={layout}
          onLayout={onLayout}
          onClose={closeMenu}
          anchor={menuButton}
        />
      ) : null}
      {/* End game asks once. A plain <dialog>: no glass, no blur, no animation. */}
      <dialog
        ref={ending}
        aria-labelledby="end-title"
        className="m-auto w-[30rem] border border-edge bg-surface p-6 text-ink backdrop:bg-ink/40"
        onClose={() => setEndingNow(false)}
      >
        <h2 id="end-title" className="text-heading font-light">
          End this game?
        </h2>
        <p className="mt-2 text-body text-slate">The mic turns off and the board closes. You&apos;ll see the post-game page next.</p>
        {endError ? (
          <p role="alert" className="mt-3 text-body text-danger">
            {endError}
          </p>
        ) : null}
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="quiet" className={cn(bordered)} onClick={() => ending.current?.close()} autoFocus>
            Keep calling
          </Button>
          <Button className="min-h-10 px-5" working={endingNow} onClick={() => void confirmEnd()}>
            End game
          </Button>
        </div>
      </dialog>
    </div>
  );
}
