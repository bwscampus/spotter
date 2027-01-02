"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button, buttonClass } from "@/components/ds/Button";
import { afterPaint } from "@/lib/afterPaint";
import { boothLines, markName, nowHere, openBoothLink, type BoothLine, type BoothLink, type Here } from "@/lib/booth/client";
import type { BoothMessage } from "@/lib/booth/wire";
import { useMicrophone } from "@/lib/audio/useMicrophone";
import { useWakeLock } from "@/lib/audio/useWakeLock";
import type { DeepgramResults } from "@/lib/deepgram/config";
import { useDeepgramStream } from "@/lib/deepgram/useDeepgramStream";
import { appendLogRows, type LogRow } from "@/lib/matching/matchLog";
import type { SpotOutcome } from "@/lib/matching/SpotterEngine";
import { isMine, layoutsFor, mineFor, viewOf, type LayoutKey, type LayoutOption } from "@/lib/live/layouts";
import { cutFrom, cutKey, goneFrom, isFlipped, withCut, withFlip, withGone, type BoardOrder } from "@/lib/live/prep/order";
import { hasUnits, removedAs } from "@/lib/live/prep/sections";
import { splitStoryline } from "@/lib/storylines/split";
import { boardOf } from "@/lib/storylines/types";
import { readGrays, writeGrays } from "@/lib/live/checkedStore";
import { readGraySwitch, writeGraySwitch } from "@/lib/live/graySwitch";
import { createGrays } from "@/lib/live/said/grays";
import { itemsOf, leaderKeys, shortId } from "@/lib/live/said/items";
import { buildListening, createListener, type Listening } from "@/lib/live/said/listen";
import { isBoardLayout, storiesBelow } from "@/lib/live/template";
import { GAME_LINKS } from "@/lib/gameLinks";
import { MY_BOARD_PATH } from "@/lib/nav";
import { clearCheckpoint, readCheckpoint, writeCheckpoint } from "@/lib/recap/checkpoint";
import { createTally, type TallySnapshot } from "@/lib/recap/tally";
import {
  buildVoice,
  hear,
  keyClose,
  NO_WORDS,
  notHearing,
  pressX,
  SETTLED,
  step,
  stretchOf,
  type Stretch,
  takeBack,
  type Waiting,
  withPick,
  wrongHearing,
} from "@/lib/live/voice";
import { SPORTS } from "@/lib/onboarding";
import type { LiveGame } from "@/lib/server/repo/live";
import { cn } from "@/lib/utils";
import { whyNotSaved } from "@/lib/whyNotSaved";
import { BoothNotice, type BoothNoticeKind } from "./BoothNotice";
import { createBoardWriter, type BoardWriter, type CloseHow, type OpenHow } from "./boardWriter";
import { bordered, MoreMenu, TopBar, TranscriptBar } from "./Frame";
import { attachCheckOff, type CheckOff } from "./checkOff";
import { writeWords } from "./heard";
import { APART_MS, attachRemove, type Removed } from "./remove";
import { closeSchedules } from "./schedule";
import { Undo, type UndoItem } from "./Undo";
import { lightStories } from "./lightStories";
import { createNotice } from "./notice";
import { useTrouble } from "./useTrouble";
import { LayoutPicker } from "./LayoutPicker";
import { MicGatePanel, useMicGate } from "./MicGate";
import { boardFor } from "./layouts";
import { BesideStories } from "./prep/StoryBoards";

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

/**
 * The booth (SPEC, Booth Partner Invite; Jed, Dec 6): the host's board
 * listens for partners; a partner's board reads the host's game, says
 * "Leave game" where the host's says End game, and hears when the host ends.
 */
export type BoothSide = { role: "host" } | { role: "partner"; host: string; leave: (gameId: string) => Promise<EndResult> };

/** Where a partner goes when their board closes, and where Done testing goes. */
const PARTNER_EXIT = "/games";

/**
 * A scheduled game's test board (Jed, Dec 6): the real board and mic, and
 * nothing counted. No tally or checkpoint, no game-log rows, no booth link,
 * name picks for this visit only. "Done testing" goes back to Games, and on
 * the game's own day Start game makes it the live game.
 */
export type TestSide = { gameDay: boolean };

/** Beside what the mic hears, never in its place. */
const orderLostLine = (teams: string[]) => `Order not saved: ${teams.join(", ")}. Move a player to try again.`;

/** The test board's note along the bottom. */
export const TEST_NOTE = "Test board: nothing is counted";

export function LiveScreen({
  game,
  endGame,
  rememberLayout,
  pickName,
  saveOrder,
  booth,
  test,
}: {
  game: LiveGame;
  endGame: (gameId: string, tally: TallySnapshot) => Promise<EndResult>;
  rememberLayout: (sport: string, key: string) => Promise<boolean>;
  pickName: (gameId: string, keep: string[], group: string[]) => Promise<boolean>;
  /** Keeps the order players were dragged into. A booth partner has none: their drags are theirs, for this visit (Jed, Dec 21). */
  saveOrder?: (gameId: string, side: string, order: BoardOrder) => Promise<boolean>;
  booth?: BoothSide;
  test?: TestSide;
}) {
  const router = useRouter();
  // The view the built-in board opens in: the one they're looking at, or the one this sport was last seen in.
  const [board, setBoard] = useState<LayoutKey>(() => (game.layout && !isMine(game.layout) ? game.layout : game.builtIn));
  const layouts = layoutsFor(game.sport, game.boards, board);
  const [chosen, setLayout] = useState<LayoutKey | null>(game.layout);
  // One of your own boards, deleted in another tab since: the built-in one, with its switch and tabs.
  const layout = chosen && isMine(chosen) && !mineFor(chosen, game.boards) ? board : chosen;
  const pick = useCallback(
    (key: LayoutKey) => {
      setLayout(key);
      if (!isMine(key)) setBoard(key);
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

  const myBoard = `${MY_BOARD_PATH}?back=${encodeURIComponent(`/games/${game.id}/${test ? "test-board" : "live"}`)}`;
  if (!layout) {
    const label = SPORTS.find((s) => s.code === game.sport)?.label ?? "Game";
    return <LayoutPicker sportLabel={label} layouts={layouts} game={game} onPick={pick} myBoard={myBoard} />;
  }
  return (
    <Live
      game={game}
      layout={layout}
      layouts={layouts}
      onLayout={pick}
      myBoard={booth?.role === "partner" ? null : myBoard}
      endGame={endGame}
      pickName={pickName}
      saveOrder={saveOrder}
      booth={test ? undefined : booth}
      test={test}
      refresh={router.refresh}
      maySleep={inBrowser && (wake === "unsupported" || wake === "denied")}
    />
  );
}

function Live({
  game,
  layout,
  layouts,
  onLayout,
  myBoard,
  endGame,
  pickName,
  saveOrder,
  booth,
  test,
  refresh,
  maySleep,
}: {
  game: LiveGame;
  layout: LayoutKey;
  layouts: LayoutOption[];
  onLayout: (key: LayoutKey) => void;
  /** Where "Upload your own board" goes, or null for a booth partner: leaving would take them out of the host's game. */
  myBoard: string | null;
  endGame: (gameId: string, tally: TallySnapshot) => Promise<EndResult>;
  pickName: (gameId: string, keep: string[], group: string[]) => Promise<boolean>;
  saveOrder?: (gameId: string, side: string, order: BoardOrder) => Promise<boolean>;
  booth?: BoothSide;
  test?: TestSide;
  refresh: () => void;
  maySleep: boolean;
}) {
  const partner = booth?.role === "partner" ? booth : null;
  const mic = useMicrophone();
  // Our own screen before the browser's mic prompt, and the blocked-mic help (SPEC, Live Screen).
  const micGate = useMicGate(mic);
  const { Board, arrange } = boardFor(game.sport, layout, game.boards);
  // Boxes and Rows are one board: a switch keeps its tiles, so whoever is open stays open (Jed, Dec 22).
  const drawn = isMine(layout) ? layout : "built-in";
  const view = viewOf(layout);
  const own = mineFor(layout, game.boards)?.template ?? null;
  // Football's two tabs (Jed, Dec 23): one team's offense beside the other's defense. The away team has the ball first (Dec 3).
  const tabs = (view !== null || isBoardLayout(own)) && hasUnits(game.sport);
  const [ball, setBall] = useState<"away" | "home">("away");
  // The order players were dragged into. Drawn at once, saved behind it; a partner's is never saved.
  const [orders, setOrders] = useState(game.orders);
  const [orderLost, setOrderLost] = useState({ home: false, away: false });
  const onOrder = (side: "home" | "away", order: BoardOrder) => {
    // Each board, and each of football's tabs, has groups of its own: one's order never drops another's.
    const all = { ...orders[side], ...order };
    setOrders((had) => ({ ...had, [side]: all }));
    if (saveOrder)
      void saveOrder(game.id, side, all)
        .catch(() => false)
        .then((saved) => setOrderLost((had) => ({ ...had, [side]: !saved })));
  };
  // The teams have changed places (Jed, Dec 30): away on the right, or underneath.
  const flipped = isFlipped(orders);
  const onFlip = () => onOrder("home", withFlip(!flipped));

  // ---------------------------------------------------------------------------
  // Taken off the board (Jed, Dec 30): a double click takes a player or a
  // storyline off this game's board, and Undo is there at once. They stay on
  // the team's page and in every other game.
  // ---------------------------------------------------------------------------
  const rail = useMemo(() => game.rail.filter((story) => !cutFrom(orders[boardOf(story)]).has(cutKey(story.key))), [game.rail, orders]);
  const stories = useMemo(() => {
    const kept = (side: "home" | "away") =>
      game.stories[side].filter((story) => !cutFrom(orders[side]).has(cutKey(story.key)) && !cutFrom(orders.home).has(cutKey(story.key)));
    return { home: kept("home"), away: kept("away") };
  }, [game.stories, orders]);
  const writer = useRef<BoardWriter | null>(null);
  /** Taps waiting to be sent to the booth: the first half of a double click never is. */
  const tapShares = useRef(new Map<string, number>());
  const [removed, setRemoved] = useState<UndoItem[]>([]);
  const [undoOpen, setUndoOpen] = useState(false);
  const closeUndo = useCallback(() => setUndoOpen(false), []);
  const takeOff = useEffectEvent((what: Removed, wereOpen: string[]) => {
    if (what.kind === "player") {
      const side = (["away", "home"] as const).find((s) => game[s].players.some((p) => p.id === what.id));
      const player = side && game[side].players.find((p) => p.id === what.id);
      if (!side || !player) return;
      window.clearTimeout(tapShares.current.get(player.id));
      tapShares.current.delete(player.id);
      writer.current?.closePlayer(player.id, "board");
      // The first click may have closed the oldest of three to open this one.
      for (const id of wereOpen) if (id !== player.id) writer.current?.reopen(id);
      const key = removedAs(player);
      onOrder(side, withGone([...goneFrom(orders[side]), key]));
      setRemoved((had) => [...had, { kind: "player", side, key, label: `${player.jersey ? `${player.jersey} ` : ""}${player.last}` }]);
    } else {
      const story = game.rail.find((s) => s.key === what.key);
      if (!story) return;
      const side = boardOf(story);
      const key = cutKey(story.key);
      onOrder(side, withCut([...cutFrom(orders[side]), key]));
      setRemoved((had) => [...had, { kind: "story", side, key, label: `“${story.headline.replace(/\.$/, "")}”` }]);
    }
    setUndoOpen(true);
  });
  const putBack = (items: readonly Pick<UndoItem, "kind" | "side" | "key">[]) => {
    for (const side of ["away", "home"] as const) {
      const own = items.filter((item) => item.side === side);
      if (!own.length) continue;
      const without = (kind: UndoItem["kind"], had: ReadonlySet<string>) =>
        [...had].filter((key) => !own.some((item) => item.kind === kind && item.key === key));
      onOrder(side, { ...withGone(without("player", goneFrom(orders[side]))), ...withCut(without("story", cutFrom(orders[side]))) });
    }
  };
  const undo = () => {
    const last = removed.at(-1);
    if (!last) return;
    putBack([last]);
    setRemoved((had) => had.slice(0, -1));
    // The one before it can still come back: the note stays up with that one.
    setUndoOpen(removed.length > 1);
  };
  /** Everyone and everything off this game's board, from this visit or an earlier one. */
  const offBoard = (["away", "home"] as const).flatMap((side): Pick<UndoItem, "kind" | "side" | "key">[] => [
    ...[...goneFrom(orders[side])].map((key) => ({ kind: "player" as const, side, key })),
    ...[...cutFrom(orders[side])].map((key) => ({ kind: "story" as const, side, key })),
  ]);
  const putAllBack = () => {
    putBack(offBoard);
    setRemoved([]);
    setUndoOpen(false);
  };
  // Off the board, so never the one a shared last name opens: the namesake still on it does. A ref, for the voice path.
  const offIds = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    offIds.current = new Set(
      (["away", "home"] as const).flatMap((side) => {
        const gone = goneFrom(orders[side]);
        return game[side].players.filter((player) => gone.has(removedAs(player))).map((player) => player.id);
      }),
    );
  }, [game, orders]);
  const onBoard = (ids: Iterable<string>) => [...ids].filter((id) => !offIds.current.has(id));
  // The coach's line reads the lines typed on the team's page: not one that was taken off.
  const boardTeams = useMemo(() => {
    const left = (team: LiveGame["home"]) => {
      const cut = new Set(game.rail.filter((story) => cutFrom(orders[boardOf(story)]).has(cutKey(story.key))).map((story) => story.headline));
      return team.storylines.some((text) => cut.has(splitStoryline(text).headline))
        ? { ...team, storylines: team.storylines.filter((text) => !cut.has(splitStoryline(text).headline)) }
        : team;
    };
    return { away: left(game.away), home: left(game.home) };
  }, [game, orders]);
  const lost = (["away", "home"] as const).filter((side) => orderLost[side]).map((side) => game[side].mascot || game[side].school);
  // Your own sheet with its storylines along the bottom takes the whole width (Jed, Dec 7).
  const below = storiesBelow(own);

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
  /** The hearing that put a player back up after three others had pushed them off, for a key close to log as wrong. */
  const reopened = useRef(new Map<string, LogRow>());
  const xPresses = useRef(new Map<string, number>());
  /** Number-only first guesses waiting for the settled words, and the closes waiting on them (lib/live/voice.ts). */
  const waiting = useRef<Pick<Waiting, "held" | "deferred">>(SETTLED);
  useEffect(() => {
    picks.current = new Set(game.voice.picks);
    shown.current = [];
    waiting.current = SETTLED;
    namesakes.current.clear();
    reopened.current.clear();
  }, [game, voice]);

  // ---------------------------------------------------------------------------
  // The game's counts for the Post-Game Screen (lib/recap/tally.ts; Jed,
  // Dec 5): ids and whole numbers in memory. The board and the log feed it;
  // End game sends it. One per game, so Refresh info and a board switch keep it.
  // ---------------------------------------------------------------------------
  const tally = useRef(createTally());
  /** The game has ended and its counts were sent: nothing more is saved in this browser. */
  const sent = useRef(false);
  const testing = Boolean(test);
  useEffect(() => {
    // A test board counts nothing: no checkpoint, so nothing reaches the game's recap.
    if (testing) return;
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
  }, [game.id, testing]);

  // ---------------------------------------------------------------------------
  // Light gray (Jed, Dec 8 and Jan 1): what was clicked, and what was said out
  // loud. One list, in memory, kept in this browser on a click or after paint;
  // a test board keeps it for this visit only. What to listen for is made when
  // the board is drawn and when its info changes, never on the voice path.
  // ---------------------------------------------------------------------------
  const grays = useRef(createGrays());
  const checks = useRef<CheckOff | null>(null);
  const listener = useRef(createListener());
  const toHear = useRef<Listening | null>(null);
  const keepGrays = () => {
    if (!testing) writeGrays(game.id, grays.current.saved());
  };
  // "Gray out what I say" (Jed, Jan 1): on until it's turned off, remembered on this laptop.
  const [grayOn, setGrayOn] = useState(() => (typeof window === "undefined" ? true : readGraySwitch()));
  const graying = useRef(grayOn);
  useEffect(() => {
    graying.current = grayOn;
  }, [grayOn]);
  const onGray = () => {
    writeGraySwitch(!grayOn);
    setGrayOn(!grayOn);
  };

  // ---------------------------------------------------------------------------
  // The booth (Jed, Dec 6): a name either of you says opens on both boards.
  // This laptop's own opens are queued on the voice path and sent after
  // paint; the other laptops' opens arrive on the link and open here with
  // the partner mark. Closes stay on each board.
  // ---------------------------------------------------------------------------
  // The board's DOM writer (made below, once per board drawn): the booth opens the other laptops' tiles through it.
  const link = useRef<BoothLink | null>(null);
  const outgoing = useRef<string[]>([]);
  const shareOpen = useRef<(id: string, how: OpenHow) => void>(() => undefined);
  // Who else has their board open: opens are sent only while someone's here.
  const here = useRef<Here>(new Map());
  const sendOpens = () => {
    const ids = outgoing.current;
    outgoing.current = [];
    link.current?.send(ids);
  };
  /** A tap is shared once it can't be the first half of a double click. A name that's called never waits. */
  const shareTap = (id: string) => {
    window.clearTimeout(tapShares.current.get(id));
    const share = () => {
      tapShares.current.delete(id);
      shareOpen.current(id, "call");
    };
    tapShares.current.set(id, window.setTimeout(share, APART_MS));
  };
  useEffect(() => {
    shareOpen.current = (id, how) => {
      if (how === "partner" || !link.current || here.current.size === 0) return;
      if (how === "tap") return shareTap(id);
      outgoing.current.push(id);
      if (outgoing.current.length === 1) afterPaint(() => sendOpens());
    };
  });
  const [boothLine, setBoothLine] = useState<BoothLine[]>([]);
  const [boothNotice, setBoothNotice] = useState<BoothNoticeKind | null>(null);
  const onBooth = useEffectEvent((message: BoothMessage) => {
    switch (message.type) {
      case "open":
        writer.current?.openPlayer(message.playerId, { from: markName(message.by) });
        return;
      case "said": {
        const now = Date.now();
        if (grays.current.partner(message.ids, { on: graying.current, past: message.past, now })) checks.current?.paint();
        keepGrays();
        // Somebody came in, or came back: what was said before they did. Clicks are never sent.
        if (message.ask) link.current?.said(grays.current.toSend(), { past: true });
        return;
      }
      case "hello":
      case "joined":
      case "left":
      case "mic": {
        here.current = nowHere(here.current, message);
        // Every new connection says what this laptop has and asks for what it missed. Alone, there's nobody to tell: whoever comes next asks.
        if (message.type === "hello" && here.current.size > 0) link.current?.said(grays.current.toSend(), { past: true, ask: true });
        const lines = boothLines(here.current, partner?.host);
        // Someone still here keeps the line; the last one out says who left.
        setBoothLine(lines.length === 0 && message.type === "left" ? [{ line: `${message.name} left`, on: false }] : lines);
        return;
      }
      case "ended":
      case "removed":
        if (!partner) return;
        link.current = null;
        here.current = new Map();
        setBoothLine([]);
        setBoothNotice(message.type);
        return;
    }
  });
  const boothRole = booth?.role;
  useEffect(() => {
    if (!boothRole) return;
    const made = openBoothLink(game.id, (message) => onBooth(message));
    link.current = made;
    return () => {
      made.close();
      if (link.current === made) link.current = null;
    };
  }, [boothRole, game.id]);
  // The others' boards say what this mic is really doing (Jed, Dec 30).
  const micOn = mic.status === "on";
  useEffect(() => {
    link.current?.mic(micOn);
  }, [micOn, boothRole, game.id]);
  /** The partner closes their board: the mic goes off and they go to Games. */
  const exitBoard = () => {
    link.current?.close();
    if (mic.status === "on" || mic.status === "starting") mic.toggle();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    window.location.replace(PARTNER_EXIT);
  };
  /** Leaves the board for another page (the test board's Done testing and Start game): the mic and full screen go off first. */
  const leaveTo = (href: string) => {
    if (mic.status === "on" || mic.status === "starting") mic.toggle();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    window.location.assign(href);
  };
  /** Continue (Jed, Dec 6): the partner keeps their board, alone, with no shared tiles. */
  const goAlone = () => {
    link.current?.close();
    link.current = null;
    setBoothNotice(null);
  };

  // The board's DOM writer: made once per board drawn, kept for the voice step.
  const boardRoot = useRef<HTMLElement | null>(null);
  const onClose = useRef<(playerId: string, how: CloseHow) => void>(() => undefined);
  useEffect(() => {
    if (!boardRoot.current) return;
    const made = createBoardWriter(boardRoot.current, {
      arrange,
      onClose: (id, how) => onClose.current(id, how),
      onOpen: (id, how) => tally.current.opened(id, how, performance.now()),
      onShare: (id, how) => shareOpen.current(id, how),
      // A player's storylines on the storyline boards stay lit while their tile is open (Jed, Dec 4). Attribute flips only.
      onOpenChange: (open) => lightStories(document.querySelector("[data-live-board]"), open),
    });
    writer.current = made;
    return () => {
      made.closeAll();
      made.destroy();
      writer.current = null;
    };
  }, [arrange, drawn]);

  const grayIt = useEffectEvent((key: string, gray: boolean) => {
    if (!gray) listener.current.broughtBack(key, Date.now());
    keepGrays();
  });
  useEffect(() => {
    if (!testing) grays.current = createGrays(readGrays(game.id));
  }, [game.id, testing]);
  useEffect(() => {
    const root = boardRoot.current?.closest<HTMLElement>("[data-live-board]");
    if (!root) return;
    let timer = 0;
    const listen = () => {
      // The game's own first, then what only this board shows (an uploaded board's notes).
      try {
        toHear.current = buildListening(game, [...itemsOf(game), ...made.items()], rail, leaderKeys(game));
      } catch {
        // Words nobody foresaw must never take the board down in a game: this one is left to clicks. Never logged with what they were.
        toHear.current = null;
        console.error("[gray] couldn't read this board's info");
      }
    };
    const made = attachCheckOff(root, {
      sport: game.sport,
      grays: grays.current,
      onClick: (key, gray) => grayIt(key, gray),
      // An uploaded board draws again once it knows its size, and a switch of view draws everyone again.
      onDraw: () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(listen, 50);
      },
    });
    checks.current = made;
    listen();
    return () => {
      window.clearTimeout(timer);
      made.destroy();
      checks.current = null;
    };
  }, [arrange, drawn, game, rail]);
  /**
   * What was just said goes gray, here and on the partner's board. Only ever run after paint, so a tile opens as fast as it did
   * without it. Matching is synchronous, and the words stay in the listener's memory.
   */
  const graySaid = (results: DeepgramResults, connectionId: number, at: number) => {
    if (!results.is_final || !toHear.current) return;
    const board = { open: writer.current?.openPlayers() ?? [], picks: new Set(onBoard(picks.current)) };
    const ids = listener.current.hear(toHear.current, results, connectionId, board, at).map(shortId);
    if (ids.length === 0) return;
    // Switched off, this board stays as it is. The partner's has its own switch.
    if (grays.current.said(ids, { on: graying.current, now: at })) checks.current?.paint();
    keepGrays();
    if (here.current.size > 0) link.current?.said(ids);
  };

  // A double click takes a player or a storyline off this board (./remove.ts).
  useEffect(() => {
    const root = boardRoot.current?.closest<HTMLElement>("[data-live-board]");
    return root
      ? attachRemove(
          root,
          (what, wereOpen) => takeOff(what, wereOpen),
          () => writer.current?.openPlayers() ?? [],
        )
      : undefined;
  }, []);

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
      // A test board's picks last for this visit only (a draft has nothing live to save them to).
      if (!testing) void pickName(game.id, keep, group).catch(() => false);
    };
  }, [game.id, pickName, testing]);

  /** Writes what the matcher decided to the board. Synchronous: attribute flips only. */
  const apply = (outcome: SpotOutcome, words: DeepgramResults["channel"]["alternatives"][number]["words"], stretch: Stretch) => {
    const next = step(voice, shown.current, outcome, words, new Set(onBoard(picks.current)), {
      ...stretch,
      held: waiting.current.held,
      deferred: waiting.current.deferred,
    });
    shown.current = next.shown;
    waiting.current = { held: next.held, deferred: next.deferred };
    const board = writer.current;
    if (!board) return;
    // A name said again while its tile is up opens nothing, and still takes a schedule off it.
    if (outcome.rows.some((row) => row.type === "repeat")) closeSchedules(document.querySelector("[data-live-board]"));
    for (const id of next.close) board.closePlayer(id, "board");
    for (const opening of next.open) {
      if (opening.again && board.openPlayers().includes(opening.id)) continue;
      // On football's other tab, they open on the one that's up: a misheard name never flips the board (Jed, Dec 23).
      if (!board.openPlayer(opening.id, { scoring: opening.scoring })) continue;
      namesakes.current.set(opening.id, onBoard(opening.namesakes));
      if (opening.again) reopened.current.set(opening.id, opening.again);
      else reopened.current.delete(opening.id);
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
    if (heard) writeWords(heard, line);
  };

  // Only ever run after paint: the browser's log, and the game's count of names said and held back.
  const logRows = (rows: LogRow[]) => {
    // A test board keeps no game log and no counts.
    if (testing) return;
    tally.current.heard(rows, voice.idOfSlot, new Set(onBoard(picks.current)));
    appendLogRows(rows.map((row) => ({ ...row, gameId: game.id })));
  };

  // HOT PATH (TECH_RULES rule 1). Called synchronously from the socket's
  // message handler. The matcher and the board's attribute flips run here;
  // the heard words and the log wait until after paint. No await, no fetch,
  // no storage: test/cardPathIsolation.test.ts.
  const onResults = (results: DeepgramResults, connectionId: number) => {
    const words = results.channel.alternatives[0]?.words ?? [];
    const outcome = hear(voice, results, connectionId);
    apply(outcome, words, stretchOf(results, connectionId));
    const at = Date.now();
    if (words.length > 0) {
      lastWordsAt.current = at;
      if (notice.shown) notice.set(false);
    }
    afterPaint(() => {
      writeHeard(results);
      logRows(outcome.rows);
      graySaid(results, connectionId, at);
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
  const trouble = useTrouble(mic.status === "on", connection);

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
    const alone = namesakes.current.get(decided.id)?.length === 0;
    board.closeAt(slot, "key");
    if (decided.wrong === null) {
      const heardAgain = reopened.current.get(decided.id);
      if (heardAgain && alone) afterPaint(() => logRows([wrongHearing(heardAgain)]));
      return;
    }
    const outcome = takeBack(voice, decided.wrong);
    // Not settled words: a number still waiting keeps waiting.
    apply(outcome, [], NO_WORDS);
    afterPaint(() => logRows(outcome.rows));
  };
  /** Tab flips football's tabs, wherever the focus is on the board. Shift+Tab still moves the focus, and so does Tab in a field, a menu or a dialog. */
  const onTabKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return;
    if ((event.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable='true']")) return;
    if (document.querySelector("dialog[open], [role='dialog'], [role='alertdialog'], [role='menu']")) return;
    event.preventDefault();
    // Not while a player is being moved: they'd be left on the other tab.
    if (event.repeat || boardRoot.current?.querySelector("[data-lifted]")) return;
    setBall((had) => (had === "away" ? "home" : "away"));
  };
  // Whoever is open and rests on the new tab stays open, like a quarterback called just before the switch, or a receiver who's
  // a cornerback there. The last play's players close.
  useLayoutEffect(() => {
    const tiles = [...(boardRoot.current?.querySelectorAll<HTMLElement>("[data-tile]") ?? [])];
    for (const tile of tiles.filter((el) => el.hasAttribute("data-open") && el.hasAttribute("data-off"))) {
      const here = tiles.find((el) => el.dataset.player === tile.dataset.player && !el.hasAttribute("data-off"));
      if (here) writer.current?.moveTo(tile.dataset.tile!, here.dataset.tile!);
      else writer.current?.close(tile.dataset.tile!);
    }
  }, [ball]);
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "Tab" && tabs) return onTabKey(event);
    if (event.key.toLowerCase() === "z" && (event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && !event.defaultPrevented) {
      if (!removed.length || (event.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      return undo();
    }
    if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey || ending.current?.open) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
    const slot = event.key === "Escape" || event.key === "x" || event.key === "X" ? 0 : event.key === "2" ? 1 : event.key === "3" ? 2 : null;
    if (slot === null) return;
    if (event.key !== "Escape") event.preventDefault();
    // A schedule over the players goes first; the next press closes the newest tile.
    if (event.key === "Escape" && closeSchedules(document.querySelector("[data-live-board]"))) return;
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
      const result = partner ? await partner.leave(game.id) : await endGame(game.id, tally.current.snapshot());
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
      setEndError(await whyNotSaved("The game didn't end. Check your connection and try again."));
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
        onMic={micGate.onMic}
        onFullScreen={toggleFullScreen}
        onMenu={() => setMenu((open) => !open)}
        onEnd={() => {
          setEndError(null);
          // Done testing: nothing to end, so no question.
          if (test) leaveTo(PARTNER_EXIT);
          // A partner whose game is over (they pressed Continue) just closes their board.
          else if (partner && !link.current) exitBoard();
          else ending.current?.showModal();
        }}
        endLabel={test ? "Done testing" : partner ? "Leave game" : "End game"}
        menuButton={menuButton}
        view={view}
        onView={onLayout}
        ball={tabs ? ball : null}
        onBall={setBall}
        flipped={flipped}
        onFlip={onFlip}
        before={
          test?.gameDay ? (
            <button type="button" onClick={() => leaveTo(GAME_LINKS.start(game))} className={buttonClass("primary", "min-h-10 px-4 whitespace-nowrap")}>
              Start game
            </button>
          ) : null
        }
      />
      <BesideStories away={game.away} home={game.home} rail={rail} bare={below} sport={own ? undefined : game.sport} flip={flipped}>
        <main
          ref={(el) => {
            boardRoot.current = el;
          }}
          className="min-h-0 min-w-0"
          aria-label="Board"
        >
          <Board
            key={drawn}
            away={boardTeams.away}
            home={boardTeams.home}
            stories={stories}
            view={view ?? undefined}
            rail={rail}
            orders={orders}
            ball={ball}
            flip={flipped}
            onOrder={onOrder}
          />
        </main>
      </BesideStories>
      <TranscriptBar
        error={mic.status === "error" ? micGate.error : null}
        trouble={trouble}
        warning={lost.length ? orderLostLine(lost) : null}
        micNote={micGate.note}
        micOn={mic.status === "on"}
        maySleep={maySleep}
        partner={boothLine}
        note={test ? TEST_NOTE : null}
      />
      <Undo open={undoOpen} item={removed.at(-1) ?? null} more={removed.length - 1} onUndo={undo} onClose={closeUndo} />
      {menu ? (
        <MoreMenu
          teams={[boardTeams.away, boardTeams.home]}
          onFind={(id) => {
            // The tile first, then the menu's own redraw.
            const opened = writer.current?.openPlayer(id, { byHand: true }) ?? false;
            if (opened) closeMenu();
            return opened;
          }}
          devices={mic.devices}
          labelsHidden={mic.labelsHidden}
          deviceId={mic.deviceId}
          onDevice={mic.selectDevice}
          onRefresh={refreshInfo}
          gray={grayOn}
          onGray={onGray}
          removed={offBoard.length}
          onPutBack={putAllBack}
          layouts={layouts}
          layout={layout}
          onLayout={onLayout}
          myBoard={myBoard}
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
          {partner ? "Leave this game?" : "End this game?"}
        </h2>
        <p className="mt-2 text-body text-slate">
          {partner
            ? `The mic turns off and your board closes. ${partner.host} keeps calling.`
            : "The mic turns off and the board closes. You\u2019ll see the post-game page next."}
        </p>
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
            {partner ? "Leave game" : "End game"}
          </Button>
        </div>
      </dialog>
      {micGate.panel ? <MicGatePanel {...micGate.panel} /> : null}
      {partner && boothNotice ? (
        <BoothNotice kind={boothNotice} host={partner.host} onClose={exitBoard} onContinue={boothNotice === "ended" ? goAlone : undefined} />
      ) : null}
    </div>
  );
}
