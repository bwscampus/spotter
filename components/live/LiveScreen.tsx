"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ds/Button";
import { afterPaint } from "@/lib/afterPaint";
import { useMicrophone } from "@/lib/audio/useMicrophone";
import { useWakeLock } from "@/lib/audio/useWakeLock";
import type { DeepgramResults } from "@/lib/deepgram/config";
import { useDeepgramStream } from "@/lib/deepgram/useDeepgramStream";
import { appendLogRows, type LogRow } from "@/lib/matching/matchLog";
import type { SpotOutcome } from "@/lib/matching/SpotterEngine";
import { layoutId, layoutsFor, type LayoutKey } from "@/lib/live/layouts";
import { clearCheckpoint, readCheckpoint, writeCheckpoint } from "@/lib/recap/checkpoint";
import { createTally, type TallySnapshot } from "@/lib/recap/tally";
import { buildVoice, hear, keyClose, notHearing, pressX, SETTLED, step, type Waiting, withPick } from "@/lib/live/voice";
import { SPORTS } from "@/lib/onboarding";
import type { LiveGame } from "@/lib/server/repo/live";
import { cn } from "@/lib/utils";
import { createBoardWriter, type BoardWriter, type CloseHow } from "./boardWriter";
import { bordered, LeftColumn, MoreMenu, TopBar, TranscriptBar } from "./Frame";
import { lightStories } from "./lightStories";
import { createNotice } from "./notice";
import { LayoutPicker } from "./LayoutPicker";
import { BOARDS } from "./layouts";

// =============================================================================
// The live screen (Phase 5, Jed, Dec 3). Everything is here when it first
// shows and appears instantly: no animation, no transition (globals.css
// switches them off inside [data-live-board]). Every tile opens on a click or
// tap (boardWriter.ts), so the board works without a mic, and with the mic on
// a name opens its tile (lib/live/voice.ts). The screen stays awake while it's
// open (TECH_RULES rule 8). Full screen uses the browser's own, and leaving it
// leaves the board working.
// =============================================================================

/** How much of what was heard the bottom bar keeps: more than fits, so it always reads to the edge. */
const HEARD_CHARS = 240;

const noSubscribe = () => () => undefined;

type EndResult = { ok: true; goTo: string } | { ok: false; message: string };

export function LiveScreen({
  game,
  endGame,
  rememberLayout,
  pickName,
}: {
  game: LiveGame;
  endGame: (gameId: string, tally: TallySnapshot) => Promise<EndResult>;
  rememberLayout: (sport: string, key: string) => Promise<boolean>;
  pickName: (gameId: string, keep: string[], group: string[]) => Promise<boolean>;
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
  const inBrowser = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );

  if (!layout) {
    const label = SPORTS.find((s) => s.code === game.sport)?.label ?? "Game";
    return <LayoutPicker sportLabel={label} layouts={layouts} onPick={pick} />;
  }
  return (
    <Live
      game={game}
      layout={layout}
      onLayout={pick}
      endGame={endGame}
      pickName={pickName}
      refresh={router.refresh}
      maySleep={inBrowser && (wake === "unsupported" || wake === "denied")}
    />
  );
}

function Live({
  game,
  layout,
  onLayout,
  endGame,
  pickName,
  refresh,
  maySleep,
}: {
  game: LiveGame;
  layout: LayoutKey;
  onLayout: (key: LayoutKey) => void;
  endGame: (gameId: string, tally: TallySnapshot) => Promise<EndResult>;
  pickName: (gameId: string, keep: string[], group: string[]) => Promise<boolean>;
  refresh: () => void;
  maySleep: boolean;
}) {
  const mic = useMicrophone();
  const { Board, arrange } = BOARDS[layoutId(game.sport, layout)];

  // ---------------------------------------------------------------------------
  // Voice. Everything the path needs is made here, before the mic turns on:
  // the matcher, the words Deepgram listens for, the link to the tiles.
  // ---------------------------------------------------------------------------
  const voice = useMemo(() => buildVoice({ sport: game.sport, home: game.home, away: game.away, voice: game.voice }), [game]);
  /** Who opens on a shared last name alone: Create Game's picks, and two × presses live. */
  const picks = useRef<ReadonlySet<string>>(new Set(game.voice.picks));
  /** The matcher's players up after the last result, newest first. */
  const shown = useRef<string[]>([]);
  /** Players the voice step opened, and who opened with them (a shared name), while their tiles stay open: for the × presses and keys. */
  const namesakes = useRef(new Map<string, string[]>());
  const xPresses = useRef(new Map<string, number>());
  /** Number-only first guesses waiting for the settled words, and the closes waiting on them (lib/live/voice.ts). */
  const waiting = useRef<Omit<Waiting, "final">>(SETTLED);
  useEffect(() => {
    picks.current = new Set(game.voice.picks);
    shown.current = [];
    waiting.current = SETTLED;
    namesakes.current.clear();
  }, [game, voice]);

  // ---------------------------------------------------------------------------
  // The game's counts for the Post-Game Screen (lib/recap/tally.ts; Jed,
  // Dec 5): ids and whole numbers in memory. The board and the log feed it;
  // End game sends it. One per game, so Refresh info and a board switch keep it.
  // ---------------------------------------------------------------------------
  const tally = useRef(createTally());
  /** The game has ended and its counts were sent: nothing more is saved in this browser. */
  const sent = useRef(false);
  useEffect(() => {
    // A reload mid-game starts from what this browser last saved for the game.
    tally.current = createTally(readCheckpoint(game.id));
    let saved = tally.current.version();
    const save = () => {
      if (sent.current || tally.current.version() === saved) return;
      saved = tally.current.version();
      writeCheckpoint(game.id, tally.current.snapshot());
    };
    // TUNING: how much of the game a crash can lose. Off the voice path: a timer, and when the page is left.
    const timer = window.setInterval(save, 2000);
    window.addEventListener("pagehide", save);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pagehide", save);
      save();
    };
  }, [game.id]);

  // The board's DOM writer: made once per board drawn, kept for the voice step.
  const boardRoot = useRef<HTMLElement | null>(null);
  const writer = useRef<BoardWriter | null>(null);
  const onClose = useRef<(playerId: string, how: CloseHow) => void>(() => undefined);
  useEffect(() => {
    if (!boardRoot.current) return;
    const made = createBoardWriter(boardRoot.current, {
      arrange,
      onClose: (id, how) => onClose.current(id, how),
      onOpen: (id, how) => tally.current.opened(id, how, performance.now()),
      // A player's storylines in the left column stay lit while their tile is open (Jed, Dec 4). Attribute flips only.
      onOpenChange: (open) => lightStories(document.querySelector("[data-live-board]"), open),
    });
    writer.current = made;
    return () => {
      made.closeAll();
      made.destroy();
      writer.current = null;
    };
  }, [arrange, layout]);

  // Two × presses on one of two players who opened together mean "not this one" (Jed, Dec 3).
  useEffect(() => {
    onClose.current = (id, how) => {
      tally.current.closed(id, how, performance.now());
      const others = namesakes.current.get(id) ?? [];
      namesakes.current.delete(id);
      if (how !== "x") return;
      const keep = pressX(xPresses.current, id, others);
      if (!keep) return;
      const group = [id, ...others];
      picks.current = withPick(picks.current, keep, group);
      void pickName(game.id, keep, group).catch(() => false);
    };
  }, [game.id, pickName]);

  /** Writes what the matcher decided to the board. Synchronous: attribute flips only. */
  const apply = (outcome: SpotOutcome, words: DeepgramResults["channel"]["alternatives"][number]["words"], final: boolean) => {
    const next = step(voice, shown.current, outcome, words, picks.current, { ...waiting.current, final });
    shown.current = next.shown;
    waiting.current = { held: next.held, deferred: next.deferred };
    const board = writer.current;
    if (!board) return;
    for (const id of next.close) board.closePlayer(id, "board");
    for (const opening of next.open) {
      // A player this board doesn't show right now (football's other possession) is missed, never swapped in (Jed, Dec 3).
      if (board.openPlayer(opening.id, { scoring: opening.scoring })) namesakes.current.set(opening.id, opening.namesakes);
    }
  };

  // What was heard, for the bottom bar. Written after paint, never kept anywhere.
  const heardFinal = useRef("");
  const lastWordsAt = useRef(0);
  const notice = useMemo(() => createNotice(() => (typeof document === "undefined" ? null : document)), []);
  const writeHeard = (results: DeepgramResults) => {
    const text = (results.channel.alternatives[0]?.transcript ?? "").trim();
    const line = `${heardFinal.current} ${text}`.trim().slice(-HEARD_CHARS);
    if (results.is_final && text) heardFinal.current = line;
    const heard = document.querySelector<HTMLElement>("[data-live-board] [data-heard]");
    if (heard) heard.textContent = line;
  };

  // Only ever run after paint: the browser's log, and the game's count of names said and held back.
  const logRows = (rows: LogRow[]) => {
    tally.current.heard(rows, voice.idOfSlot, picks.current);
    appendLogRows(rows.map((row) => ({ ...row, gameId: game.id })));
  };

  // HOT PATH (TECH_RULES rule 1). Called synchronously from the socket's
  // message handler. The matcher and the board's attribute flips run here;
  // the heard words and the log wait until after paint. No await, no fetch,
  // no storage: test/cardPathIsolation.test.ts.
  const onResults = (results: DeepgramResults, connectionId: number) => {
    const words = results.channel.alternatives[0]?.words ?? [];
    const outcome = hear(voice, results, connectionId);
    apply(outcome, words, results.is_final);
    if (words.length > 0) {
      lastWordsAt.current = Date.now();
      if (notice.shown) notice.set(false);
    }
    afterPaint(() => {
      writeHeard(results);
      logRows(outcome.rows);
    });
  };

  const connection = useDeepgramStream({
    graph: mic.graph,
    enabled: mic.status === "on",
    keyterms: voice.keyterms,
    boost: mic.source === "room",
    onResults: (results, _receivedAt, connectionId) => onResults(results, connectionId),
  });
  const listening = mic.status === "on" && connection.status === "open";

  // "Not hearing anything" (SPEC: 75 seconds): checked once a second, off the voice path.
  useEffect(() => {
    if (!listening) return;
    const since = Date.now();
    heardFinal.current = "";
    const timer = window.setInterval(() => {
      const quiet = notHearing(Date.now(), since, lastWordsAt.current);
      if (quiet !== notice.shown) notice.set(quiet);
    }, 1000);
    return () => {
      window.clearInterval(timer);
      // Off the screen too, not only in our note of it: a reconnect would leave it up for good.
      notice.set(false);
    };
  }, [listening, notice]);

  // Keys (Jed, Dec 3): Esc and X close the newest tile, 2 and 3 the second and third newest (nothing when
  // there's no such tile). A tile the matcher opened alone is logged as a wrong match (lib/live/voice.ts keyClose).
  const ending = useRef<HTMLDialogElement | null>(null);
  const takeDown = (slot: number) => {
    const board = writer.current;
    if (!board) return;
    const decided = keyClose(board.openPlayers(), slot, shown.current, namesakes.current);
    if (!decided) return;
    board.closeAt(slot, "key");
    if (decided.wrong === null) return;
    const outcome = voice.engine.markSlotWrong(decided.wrong);
    // Not settled words: a number still waiting keeps waiting.
    apply(outcome, [], false);
    afterPaint(() => logRows(outcome.rows));
  };
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey || ending.current?.open) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
    const slot = event.key === "Escape" || event.key === "x" || event.key === "X" ? 0 : event.key === "2" ? 1 : event.key === "3" ? 2 : null;
    if (slot === null) return;
    if (event.key !== "Escape") event.preventDefault();
    takeDown(slot);
  });
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => onKeyDown(event);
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
      const result = await endGame(game.id, tally.current.snapshot());
      if (result.ok) {
        sent.current = true;
        clearCheckpoint(game.id);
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
    <div data-live-board className="relative grid h-dvh w-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-page text-ink">
      <TopBar
        away={game.away}
        home={game.home}
        neutral={game.neutral}
        mic={{ status: mic.status, graph: mic.graph }}
        listening={listening}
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
        <LeftColumn teams={[game.away, game.home]} stories={game.stories} />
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
      <TranscriptBar
        error={mic.status === "error" ? mic.error : mic.status === "on" && connection.status === "failed" ? connection.reason : null}
        micOn={mic.status === "on"}
        maySleep={maySleep}
      />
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
