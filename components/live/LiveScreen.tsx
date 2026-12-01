"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { GameBoard, type BoardHandle, type PracticeProps } from "@/components/board/GameBoard";
import { useFullScreen, type BoardStatus, type BoardTab } from "@/components/board/BoardTopBar";
import { ConfirmModal } from "@/components/ds/Modal";
import { SignOutButton } from "@/components/SiteHeader";
import { DevicePicker } from "@/components/live/DevicePicker";
import { FeedbackCard } from "@/components/live/FeedbackCard";
import { LevelMeter } from "@/components/live/LevelMeter";
import { MicSource } from "@/components/live/MicSource";
import { RefreshRosters } from "@/components/live/RefreshRosters";
import { ScreenAwake } from "@/components/live/ScreenAwake";
import { applyResult, EMPTY_TRANSCRIPT, TranscriptLine } from "@/components/live/TranscriptLine";
import { ALERTS, pickAlert, type AlertAction, type AlertKind, type BoardAlert } from "@/lib/board/alerts";
import { boardPlayersOf, boardTeams, linkPlayers } from "@/lib/board/boardGame";
import type { Seat, TemplateId } from "@/lib/board/types";
import { useOnline } from "@/lib/ui/useOnline";
import { setGameId, track } from "@/lib/analytics/track";
import { afterPaint } from "@/lib/afterPaint";
import { useMicrophone } from "@/lib/audio/useMicrophone";
import { QuietWatch } from "@/lib/audio/quietWatch";
import { useWakeLock } from "@/lib/audio/useWakeLock";
import { ALARM_WORDS, ConnectionWatch, type Alarm } from "@/lib/game/connectionWatch";
import { IDLE_WORDS, IdleWatch, type IdleReason } from "@/lib/game/idleWatch";
import { playAlarmTone } from "@/lib/game/tone";
import { getHidden, getServerHidden, subscribeVisibility } from "@/lib/game/visibility";
import type { DeepgramResults } from "@/lib/deepgram/config";
import { useDeepgramStream, type AudioLevel } from "@/lib/deepgram/useDeepgramStream";
import { endGame } from "@/lib/game/calledGames";
import {
  countMicStretch,
  countReconnect,
  countRefresh,
  countBooth,
  countRemoval,
  countResult,
  EMPTY_COUNTS,
  readLiveCounts,
  writeLiveCounts,
  type LiveCounts,
} from "@/lib/game/liveCounts";
import { cardRemovedProps } from "@/lib/game/liveEvents";
import { BoothScreen, type BoothNote, type EngineStep } from "@/lib/game/boothScreen";
import type { BoothBridge } from "@/lib/game/boothBridge";
import type { BoothMessage, CardEvent } from "@/lib/booth/wire";
import { ScoringCue, type ScoringEvent, type ViewChange } from "@/lib/game/scoringCue";
import { playerKey } from "@/lib/cards/playerKey";
import {
  gameTitle,
  getGameSnapshot,
  getServerGameSnapshot,
  readGameSnapshot,
  subscribeGameSnapshot,
  type GameSnapshot,
} from "@/lib/game/snapshot";
import { INITIAL_KEY_STATE, isTextEntry, reduceLiveKey, type RemovalKey } from "@/lib/keys";
import { speechFailureMessage } from "@/lib/messages";
import { logWriter } from "@/lib/log/gameLog";
import { LOG_SHARED_NOTE, setShareChoice, shareChoice } from "@/lib/log/shareLog";
import { Switch } from "@/components/ui/Switch";
import { gameRecord, resultRecord } from "@/lib/log/records";
import type { LogRow } from "@/lib/matching/matchLog";
import type { NumberContext } from "@/lib/matching/numbers";
import { SpotterEngine } from "@/lib/matching/SpotterEngine";
import { isSport } from "@/lib/rosters/types";
import type { WatchlistEntry, WatchlistPlayer } from "@/lib/watchlist";

/** How often the silence alarm looks, while a game is open. */
const WATCH_TICK_MS = 1000;

// Stable references so the engine and the stream are not rebuilt every render.
const NO_WATCHLIST: WatchlistEntry[] = [];
const NO_KEYTERMS: string[] = [];
const NO_NUMBERS: NumberContext = { sport: null, teamCues: [] };
const NO_PLAYERS: WatchlistPlayer[] = [];

function roundMs(ms: number | null) {
  return ms === null ? null : Math.round(ms * 10) / 10;
}

/**
 * Share a scrubbed copy of this game's log when it ends (lib/log/shareLog.ts):
 * the choice made at setup, changeable until End game. It lives in this
 * browser's storage.
 */
function ShareToggle({ gameId }: { gameId: string }) {
  // Only mounted when the ⋯ menu is opened, so it is always on the client.
  const [on, setOn] = useState(() => shareChoice(gameId));
  return (
    <div className="flex max-w-80 flex-col gap-1">
      <span className="text-[11px] font-semibold uppercase tracking-widest text-neutral-500">Share game log</span>
      <Switch
        checked={on}
        onChange={(next) => {
          setShareChoice(gameId, next);
          setOn(next);
        }}
        label="Share a copy of this game's log, last names kept"
      />
      <p className="text-xs text-neutral-500">{on ? LOG_SHARED_NOTE : "Nothing is sent. The log stays in this browser."}</p>
    </div>
  );
}

/** The keys, learnable from the menu. `flip`: this sport has a possession to flip, so Tab is a key too. */
function BoardKeys({ flip = false }: { flip?: boolean }) {
  const key = "border border-sb-ink px-1 font-sb-mono font-bold";
  return (
    <div className="flex flex-col gap-1">
      <span className="font-sb-mono text-xs font-semibold text-sb-ink-3">KEYS</span>
      <p className="m-0 text-sm">
        <kbd className={key}>X</kbd> closes the newest box · <kbd className={key}>2</kbd> the second newest · <kbd className={key}>3</kbd> the oldest
      </p>
      {flip && (
        <p className="m-0 text-sm">
          <kbd className={key}>Tab</kbd> flips which team has the ball
        </p>
      )}
    </div>
  );
}

/** One titled group in the Game menu. */
function MenuGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="font-sb-mono text-xs font-semibold text-sb-ink-3">{title}</span>
      {children}
    </div>
  );
}

/**
 * The live screen: the board (components/board/GameBoard.tsx), driven by the
 * mic, Deepgram and the matcher exactly as the old card stage was.
 *
 * This file is the speech path's home. The mic, the socket, the engine, the
 * silence alarm, the booth and the log all live here, as before. What changed
 * in build phase 2 is only where a match goes: `showPlayers` hands the board a
 * list of open boxes instead of writing cards.
 */
export function LiveScreen({
  hasApiKey,
  booth,
  boothStatus,
  boothMenu,
  seat = "pbp",
  template = null,
  homeSide,
  fill = "window",
  fs,
  practice,
}: {
  hasApiKey: boolean;
  /**
   * Booth partners (Nov 15): this game's live connection to the other
   * laptops in the booth, built outside the card path (lib/booth/link.ts).
   * Without it the game is called alone, exactly as before.
   */
  booth?: BoothBridge;
  /** The booth's connection line for the Game menu. */
  boothStatus?: ReactNode;
  /** The host's booth controls (the code, the link, who is in) for the Game menu. */
  boothMenu?: ReactNode;
  /** What an open box shows. A PA announcer gets number, name and pronunciation only. */
  seat?: Seat;
  /** The board template. The sport's default when left out. */
  template?: TemplateId | null;
  /** Court sports: which side of the screen the home team sits on. Right when left out. */
  homeSide?: "left" | "right";
  /** "window": the board is the whole window. "box": it fills the box it is put in (setup's Try it step, under a bar). */
  fill?: "window" | "box";
  /** The board's base font size in px, from calibration. */
  fs?: number;
  /**
   * Practice mode: a made-up game handed in, instead of the one saved in this
   * browser. Nothing about it is counted, logged or saved, and End game is
   * not offered. Keep the object the same between renders.
   */
  practice?: { game: GameSnapshot; rail: PracticeProps };
}) {
  const router = useRouter();
  const mic = useMicrophone();
  const [transcript, setTranscript] = useState(EMPTY_TRANSCRIPT);
  // How loud the sound reaching Deepgram is, once a second from the worklet,
  // and whether speech has stayed too quiet to transcribe even with the boost.
  const [level, setLevel] = useState<AudioLevel | null>(null);
  const [tooQuiet, setTooQuiet] = useState(false);
  const quietWatchRef = useRef(new QuietWatch());
  const levelReportsRef = useRef(0);
  // The silence alarm (Oct 4): when words and levels last arrived, the watch,
  // and what it says. Written after paint and read once a second, never on
  // the hot path.
  const lastWordsAtRef = useRef<number | null>(null);
  const lastLevelAtRef = useRef<number | null>(null);
  const speechDbRef = useRef<number | null>(null);
  const watchRef = useRef(new ConnectionWatch());
  const watchGameRef = useRef<string | null>(null);
  const [alarm, setAlarm] = useState<Alarm | null>(null);
  // The idle stop (pre-launch audit H4): listening ends on its own after long
  // quiet or a very long stretch, and the screen says why until Listen.
  const idleRef = useRef(new IdleWatch());
  const [idleStop, setIdleStop] = useState<IdleReason | null>(null);
  const keyStateRef = useRef(INITIAL_KEY_STATE);
  // How the game went, for called_games and game.ended. A ref, not state:
  // nothing on screen depends on it until the game ends.
  const countsRef = useRef<LiveCounts>(EMPTY_COUNTS);
  const countsGameRef = useRef<string | null>(null);
  const micOnSinceRef = useRef<number | null>(null);
  const reconnectingRef = useRef(false);
  // When each roster slot last went up, for "seconds since shown" on a removal.
  const shownAtRef = useRef(new Map<string, number>());
  // Set while End game is navigating away, so clearing the game does not
  // bounce through the menu, or count anything, on the way out.
  const endingRef = useRef(false);
  // Whether the announcer means to be listening (audit, Nov 1). Set by Listen,
  // cleared by Stop, the idle stop and End game. A mic that ends on its own (a
  // headset unplugged) leaves it set, so the silence alarm sees a mic that
  // should be on and is not, and plays the tone and reopens it.
  const wantListenRef = useRef(false);
  const [ending, setEnding] = useState(false);
  // Set once End game has written the counts and the game is cleared: the
  // feedback card takes the screen until it is saved or skipped.
  const [finished, setFinished] = useState<{ gameId: string; title: string; note?: string } | null>(null);
  const boardRef = useRef<BoardHandle>(null);
  // What was last handed to show(), so a removal can say how many cards were up.
  const lastShownRef = useRef<WatchlistPlayer[]>(NO_PLAYERS);
  const engineRef = useRef<SpotterEngine | null>(null);
  // Which watchlist the current engine was built from, so a refresh rebuilds it.
  const engineWatchlistRef = useRef<WatchlistEntry[] | null>(null);
  // Which card leads with its scoring numbers (Nov 15), listening beside the
  // engine and rebuilt with it. Never decides which card is up.
  const cueRef = useRef<ScoringCue | null>(null);
  // Booth partners (Nov 15): this screen's cards from this mic's engine and
  // the partners' mics, rebuilt with the engine. In a solo game it hands the
  // engine's own list straight through (lib/game/boothScreen.ts).
  const screenRef = useRef<BoothScreen | null>(null);
  // The host took this laptop out of the booth.
  const [boothNotice, setBoothNotice] = useState<"removed" | null>(null);
  // The host refreshed the rosters: this laptop refreshes too.
  const [refreshAsked, setRefreshAsked] = useState(0);
  // The board's own controls: which tab, whether the Game menu or the End game question is open.
  const [tab, setTab] = useState<BoardTab>("board");
  const [menuOpen, setMenuOpen] = useState(false);
  const [askEnd, setAskEnd] = useState(false);
  // Alerts the announcer closed with ×, and the ones that come from an event rather than a state.
  const [hiddenAlerts, setHiddenAlerts] = useState<ReadonlySet<AlertKind>>(new Set());
  const [rosterChanged, setRosterChanged] = useState<number | null>(null);
  const [partnerNews, setPartnerNews] = useState<"in" | "out" | null>(null);
  const partnersOnlineRef = useRef<number | null>(null);
  const fullScreen = useFullScreen();
  const online = useOnline();

  // The game lives in localStorage, which React cannot see. Reading it through
  // a store means the server renders "no game" and the browser swaps in the
  // real one on the first paint, with no hydration mismatch.
  const stored = useSyncExternalStore(subscribeGameSnapshot, getGameSnapshot, getServerGameSnapshot);
  const game = practice ? practice.game : stored;
  // Practice keeps nothing: no counts, no log, no events.
  const keep = !practice;

  const watchlist = game ? game.watchlist : NO_WATCHLIST;
  const keyterms = game ? game.keyterms : NO_KEYTERMS;
  const gameId = game?.gameId ?? null;

  // When the game was built, so an utterance can say how far into it a thing
  // was said. Deepgram's own clock restarts at zero on every socket.
  const builtAtMs = useMemo(() => {
    if (!game) return null;
    const parsed = Date.parse(game.builtAt);
    return Number.isFinite(parsed) ? parsed : null;
  }, [game]);

  // What a number means in this game: the sport's vetoes and the words that
  // name each side. Built once per game, so the hot path only reads it.
  const numbers: NumberContext = useMemo(() => {
    if (!game) return NO_NUMBERS;
    return { sport: isSport(game.sport) ? game.sport : null, teamCues: game.teamCues };
  }, [game]);

  /** Updates the counts and mirrors them, so a reload mid-game keeps them. Never in the hot path. */
  const bump = (update: (counts: LiveCounts) => LiveCounts) => {
    if (endingRef.current || gameId === null || !keep) return;
    countsRef.current = update(countsRef.current);
    writeLiveCounts(gameId, countsRef.current);
  };

  // The board's players and teams, and the link between a box and the engine's
  // own player objects. Settled once per game, so the hot path only reads maps.
  const boardPlayers = useMemo(() => (game ? boardPlayersOf(game) : []), [game]);
  const teams = useMemo(() => (game ? boardTeams(game) : null), [game]);
  const links = useMemo(() => (game ? linkPlayers(game, boardPlayers) : null), [game, boardPlayers]);
  const schedules = useMemo(() => ({ H: game?.home.schedule ?? [], A: game?.away.schedule ?? [] }), [game]);

  /**
   * Every change to the open boxes goes through here, so the players last put
   * up are always known. HOT PATH on one of its callers: the board is told
   * which boxes are open, newest first, by key. `named` are the players a
   * voice just named, which is what football's possession flip counts.
   */
  const showPlayers = (players: WatchlistPlayer[], named: readonly WatchlistPlayer[] = NO_PLAYERS) => {
    lastShownRef.current = players;
    const keyOf = links?.keyOf;
    if (!keyOf) return;
    const cue = cueRef.current?.views();
    // In a solo game the cue's own map; with a partner's card up, his view for it.
    const views = screenRef.current ? screenRef.current.views(cue) : cue;
    const keys: string[] = [];
    const viewOf = new Map<string, "scoring" | "facts">();
    for (const player of players) {
      const key = keyOf.get(player);
      if (key === undefined) continue;
      keys.push(key);
      const view = views?.get(player);
      if (view) viewOf.set(key, view);
    }
    const namedKeys: string[] = [];
    for (const player of named) {
      const key = keyOf.get(player);
      if (key !== undefined) namedKeys.push(key);
    }
    boardRef.current?.show(keys, viewOf, namedKeys);
  };

  /** One open box changes which stat line leads. HOT PATH on one of its callers. */
  const turnCard = (player: WatchlistPlayer, view: "scoring" | "facts") => {
    const key = links?.keyOf.get(player);
    if (key !== undefined) boardRef.current?.turn(key, view);
  };

  // A game opened, or reopened after a reload: pick up the counts it had.
  useEffect(() => {
    if (gameId === null || countsGameRef.current === gameId || !keep) return;
    countsGameRef.current = gameId;
    countsRef.current = readLiveCounts(gameId);
    // Every event from here on belongs to this game.
    setGameId(gameId);
    return () => setGameId(null);
  }, [gameId, keep]);

  // A new watchlist (the game opening, or Refresh rosters) means nothing on
  // screen from the old one, and a new engine. The engine is also rebuilt in
  // the hot path if a result gets there first; whichever runs first wins and
  // the other sees it is already current.
  useEffect(() => {
    if (!game) return;
    if (engineWatchlistRef.current !== watchlist) {
      engineRef.current = new SpotterEngine(watchlist, numbers);
      cueRef.current = new ScoringCue(numbers.sport, watchlist);
      screenRef.current = new BoothScreen(watchlist);
      engineWatchlistRef.current = watchlist;
    }
    shownAtRef.current = new Map();
    showPlayers(NO_PLAYERS);
    // The log says which rosters every result after this was matched against.
    if (keep) logWriter().push(gameRecord(game, Date.now()));
    // showPlayers only writes a ref and the DOM, so it is not a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchlist, numbers]);

  // The live screen exists to call a game. With none saved in this browser
  // there is nothing to listen for, so go back to the menu rather than sit on
  // an empty screen. Storage is read directly: the first render on the client
  // still carries the server's "no game", and that must not trigger a bounce.
  useEffect(() => {
    if (endingRef.current || practice) return;
    if (readGameSnapshot() === null) router.replace("/home");
  }, [game, router, practice]);

  /** Booth partners (Nov 15): what this screen did with the partners' cards, into the browser log and the counts. After paint. */
  const noteBooth = (notes: readonly BoothNote[]) => {
    if (gameId === null || notes.length === 0 || !keep) return;
    const log = logWriter();
    const at = Date.now();
    let remoteShown = 0;
    let deduped = 0;
    for (const note of notes) {
      log.push({
        kind: "booth",
        gameId,
        at,
        what: note.what,
        from: note.from ?? null,
        playerKey: note.player ? playerKey(note.player) : null,
      });
      if (note.what === "remote_up") remoteShown += 1;
      if (note.what === "remote_deduped" || note.what === "local_deduped") deduped += 1;
    }
    bump((counts) => countBooth(counts, remoteShown, deduped));
  };

  /**
   * The announcer says a card up is wrong: take it down and log it.
   *
   * `slot` counts from the top of the screen, so 0 is the newest. Outside the
   * hot path, on a key press. The row it writes is the only record of a false
   * match that Spotter did not decide for itself.
   */
  const takeDown = (slot: number, key: RemovalKey) => {
    const engine = engineRef.current;
    if (!engine || gameId === null) return;
    const onScreen = lastShownRef.current.length;
    // A partner's card comes down on this screen only (Nov 15): never the
    // engine, so never this mic's wrong match, and never sent to him.
    // The box about to close, so the board's toast can name it.
    const closing = lastShownRef.current[slot];
    const closingKey = closing ? links?.keyOf.get(closing) : undefined;
    const pick = screenRef.current?.takeDown(slot, Date.now());
    // A box opened by tap just closes: nothing was matched, so nothing was wrong.
    if (pick && "tap" in pick) {
      showPlayers(screenRef.current!.players());
      if (closingKey !== undefined) boardRef.current?.toastClosed(closingKey);
      return;
    }
    if (pick && "remote" in pick) {
      const player = pick.remote;
      showPlayers(screenRef.current!.players());
      if (closingKey !== undefined) boardRef.current?.toastClosed(closingKey);
      afterPaint(() => noteBooth([{ what: "remote_removed", player, from: pick.from }]));
      return;
    }
    if (pick === null) return;
    const outcome = engine.markSlotWrong(pick ? pick.engineSlot : slot);
    if (outcome.rows.length === 0) return;
    if (outcome.display) {
      // A takedown is this screen's correction: nothing about it goes to the partners.
      screenRef.current?.fromEngine(outcome.display.players, outcome.rows, Date.now(), false);
      showPlayers(screenRef.current ? screenRef.current.players() : outcome.display.players);
    }
    // Names the box that closed, because the board alone barely changes:
    // whatever the wrong one pushed off comes straight back.
    if (closingKey !== undefined) boardRef.current?.toastClosed(closingKey);

    afterPaint(() => {
      if (!keep) return;
      const log = logWriter();
      for (const row of outcome.rows) log.push({ kind: "row", gameId, at: Date.parse(row.at), row });
      bump((counts) => countRemoval(counts, key));
      if (!outcome.wrong) return;
      // The shape of the mistake goes to analytics. The surname, the number and
      // the words that scored stay in the row above, which never leaves this browser.
      const wrongRow = outcome.rows.find((row) => row.type === "wrong");
      const shownTimes = (wrongRow?.slots ?? [])
        .map((slotKey) => shownAtRef.current.get(slotKey))
        .filter((at): at is number => at !== undefined);
      const since = shownTimes.length > 0 ? (Date.now() - Math.max(...shownTimes)) / 1000 : null;
      track("names.card_removed", cardRemovedProps(outcome.wrong, key, onScreen, since));
    });
  };

  /** A box or a chip was tapped, or a practice name: it opens as the newest. Never logged as a match. */
  const openByTap = (key: string) => {
    const player = links?.playerOf.get(key);
    const screen = screenRef.current;
    if (!player || !screen || endingRef.current) return;
    screen.fromTap(player, Date.now());
    showPlayers(screen.players());
    boardRef.current?.clearToast();
    boardRef.current?.practise(key);
  };

  /**
   * Everything a result leads to that is not the card itself: the browser log,
   * the counts, the lists on screen. Runs after paint, never in handleResults.
   */
  const afterResult = (
    results: DeepgramResults,
    arrivedAt: number,
    connectionId: number,
    rows: LogRow[],
    latencyMs: number | null,
    domMs: number | null,
  ) => {
    if (gameId === null) return;
    const text = results.channel.alternatives[0]?.transcript ?? "";
    // Any result with words is Deepgram hearing: what the silence alarm waits for.
    if (text.length > 0) lastWordsAtRef.current = arrivedAt;
    if (!keep) {
      setTranscript((previous) => applyResult(previous, text, results.is_final));
      return;
    }
    const log = logWriter();
    // Every result, interims included: a replay needs exactly what the engine saw.
    log.push(resultRecord(gameId, results, arrivedAt, connectionId));
    // Interims are rewritten by the next one; only a final is something said.
    if (results.is_final && text.length > 0) {
      log.push({
        kind: "utterance",
        gameId,
        at: arrivedAt,
        connectionId,
        text,
        offsetMs: builtAtMs === null ? 0 : Math.max(0, arrivedAt - builtAtMs),
      });
    }
    if (rows.length > 0) {
      for (const row of rows) {
        const logged: LogRow =
          row.type === "match" ? { ...row, gameId, latencyMs: roundMs(latencyMs), domMs: roundMs(domMs) } : { ...row, gameId };
        log.push({ kind: "row", gameId, at: Date.parse(row.at), row: logged });
        if (row.type === "match") for (const slot of row.slots ?? []) shownAtRef.current.set(slot, arrivedAt);
      }
      bump((counts) => countResult(counts, rows, latencyMs));
    }
    setTranscript((previous) => applyResult(previous, text, results.is_final));
  };

  /**
   * The scoring words heard, into the browser log, and a card newly leading
   * with its scoring numbers, to analytics: where the word was and the sport,
   * never the player. After paint, never in handleResults.
   */
  const afterScoring = (events: readonly ScoringEvent[], changes: readonly ViewChange[]) => {
    if (gameId === null || !keep || (events.length === 0 && changes.length === 0)) return;
    const log = logWriter();
    const at = Date.now();
    for (const event of events) {
      log.push({
        kind: "scoring_cue",
        gameId,
        at,
        word: event.word,
        where: event.where,
        playerKey: playerKey(event.player),
        view: event.reverted ? "facts" : "scoring",
        reverted: event.reverted,
      });
    }
    for (const change of changes) {
      // Only a card that shows something new: a player with no scoring numbers keeps the card as it was.
      if (change.view !== "scoring" || (change.player.face?.scoring?.length ?? 0) === 0) continue;
      const cue = events.find((event) => event.player === change.player && !event.reverted)?.where ?? "key";
      track("names.scoring_view", { cue, ...(numbers.sport ? { sport: numbers.sport } : {}) });
    }
  };

  /**
   * Booth partners (Nov 15): tells the partners what this mic's engine just
   * did, after paint, by roster player id. Never a takedown, never a card
   * pushed off, never anything at all in a solo game.
   */
  const afterEngineStep = (step: EngineStep, changes: readonly ViewChange[]) => {
    noteBooth(step.notes);
    const screen = screenRef.current;
    if (!booth || !screen) return;
    const cue = cueRef.current;
    const up = step.up.filter((player) => player.rosterId);
    if (up.length > 0) {
      booth.send({ kind: "up", ids: screen.idsOf(up), views: up.map((player) => cue?.viewOf(player) ?? "facts") });
    }
    const down = screen.idsOf(step.down);
    if (down.length > 0) booth.send({ kind: "down", ids: down });
    // A scoring word turned a card this mic put up: the partners' copies turn too.
    for (const change of changes) {
      const ids = screen.idsOf([change.player]);
      if (ids.length > 0 && screen.sourceOf(change.player) === "local") booth.send({ kind: "view", ids, view: change.view });
    }
  };

  /** The players a partner's mic just put up, out of what the booth screen noted. */
  const namedBy = (notes: readonly BoothNote[]): WatchlistPlayer[] => {
    const named: WatchlistPlayer[] = [];
    for (const note of notes) if (note.what === "remote_up" && note.player) named[named.length] = note.player;
    return named;
  };

  // HOT PATH, the partners' half (Nov 15): a card event relayed from another
  // laptop in the booth, from the live connection's message handler. Placed
  // and written exactly as this mic's own cards are, synchronously; the log
  // and the counts wait until after paint.
  const handleRemote = (from: 0 | 1 | 2, event: CardEvent) => {
    const screen = screenRef.current;
    if (!screen || endingRef.current) return;
    const step = screen.fromPartner(from, event, Date.now());
    // The players his voice just named count toward football's possession flip, like this mic's.
    if (step.changed) showPlayers(screen.players(), namedBy(step.notes));
    else for (const turn of step.turns) turnCard(turn.player, turn.view);
    afterPaint(() => noteBooth(step.notes));
  };

  // HOT PATH. Called synchronously from the socket's message handler with the
  // time the result arrived. Matching is synchronous and the card is written
  // straight into the DOM. The log, the counts and React state wait until after
  // paint. No await, no fetch, no storage, no Supabase: see
  // test/cardPathIsolation.test.ts.
  const handleResults = (results: DeepgramResults, receivedAt: number, connectionId: number) => {
    const arrivedAt = Date.now();
    if (engineWatchlistRef.current !== watchlist) {
      engineRef.current = new SpotterEngine(watchlist, numbers);
      cueRef.current = new ScoringCue(numbers.sport, watchlist);
      screenRef.current = new BoothScreen(watchlist);
      engineWatchlistRef.current = watchlist;
    }
    const engine = engineRef.current!;
    const outcome = engine.process(results, connectionId);
    // Scoring words beside the names the engine spotted (Nov 15). Reads the
    // engine's answer, never changes it: only what a card up leads with.
    const scoring = cueRef.current!.heard(results, connectionId, outcome.rows);
    // Booth partners (Nov 15): the engine's list with the partners' cards. In
    // a solo game, the engine's list itself, exactly when the engine gave one.
    const step = screenRef.current!.fromEngine(outcome.display?.players, outcome.rows, arrivedAt);

    let domMs: number | null = null;
    if (step.changed) {
      // The engine hands over the cards themselves: every one of them has been
      // sitting in memory since the game was built.
      showPlayers(screenRef.current!.players(), step.up);
      domMs = performance.now() - receivedAt;
    } else {
      // A scoring word after a name already up: that box, in place.
      for (const change of scoring.changes) turnCard(change.player, change.view);
    }

    afterPaint((paintedAt) => {
      // null when the page was hidden: nothing was painted, so there is no paint latency.
      const latencyMs = outcome.display && paintedAt !== null ? paintedAt - receivedAt : null;
      afterResult(results, arrivedAt, connectionId, outcome.rows, latencyMs, domMs);
      afterScoring(scoring.events, scoring.changes);
      afterEngineStep(step, scoring.changes);
      if (outcome.rows.length > 0) {
        // A new box open is a new thing to be right or wrong about, and
        // the last correction is no longer what the board is about.
        if (outcome.display) boardRef.current?.clearToast();
      }
    });
  };

  const connection = useDeepgramStream({
    graph: mic.graph,
    enabled: hasApiKey,
    keyterms,
    boost: mic.source === "room",
    // Once a second, never on the hot path: the header's readout, the too-quiet
    // warning, and every fifth report into the browser log.
    onLevel: (next) => {
      lastLevelAtRef.current = Date.now();
      speechDbRef.current = next.speechDb;
      setLevel({ speechDb: Math.round(next.speechDb), gainDb: Math.round(next.gainDb) });
      setTooQuiet(quietWatchRef.current.update(next, Date.now()));
      if (game && keep && ++levelReportsRef.current % 5 === 0) {
        logWriter().push({
          kind: "audio",
          gameId: game.gameId,
          at: Date.now(),
          speechDb: Math.round(next.speechDb * 10) / 10,
          gainDb: Math.round(next.gainDb * 10) / 10,
          source: mic.source,
        });
      }
    },
    onResults: handleResults,
  });

  const micOn = mic.status === "on";

  // X, 2 and 3 close a box; Tab flips football's possession. No
  // dependency array on purpose: the handler closes over the current engine
  // and watchlist, and swapping one listener per render costs nothing next to
  // a stale one taking the wrong card down.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // The game is over: the digits belong to the feedback card, and there is no card to take down.
      // And while "End this game?" is asking, every key belongs to that question.
      if (endingRef.current || askEnd) return;
      const { state, action, handled } = reduceLiveKey(keyStateRef.current, {
        key: event.key,
        repeat: event.repeat,
        modifier: event.metaKey || event.ctrlKey || event.altKey,
        textEntry: isTextEntry(event.target),
        shift: event.shiftKey,
        now: Date.now(),
        // Tab is also how a keyboard moves between controls, so it only flips
        // while the board itself is showing with nothing open over it.
        // A football board with too few positions is in number order and has nothing to flip.
        flipKey: boardRef.current?.canFlip() === true && tab === "board" && !menuOpen,
      });
      keyStateRef.current = state;
      if (!handled) return;
      event.preventDefault();
      // 3 is "the oldest box" (docs/SPEC.md section 7), which is the second one when only two are open.
      if (action.type === "removeCard") takeDown(action.key === "3" ? Math.max(0, lastShownRef.current.length - 1) : action.slot, action.key);
      else if (action.type === "flip") boardRef.current?.flip();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // The laptop dozing mid-game cuts the mic, so the screen is held awake for
  // as long as the mic is open. Nowhere near the hot path.
  const wakeLock = useWakeLock(micOn);

  // The silence alarm (Oct 4). Once a second while a game is open, and on
  // every change below, the watch is told what the screen knows and says what
  // to do: its events go to the browser log, a raise plays one tone and asks
  // for a reconnect with a fresh token (the mic first when the mic is the
  // problem), and it clears itself when words come back. A quiet booth never
  // sets it off: it needs speech-level sound at the mic with nothing coming
  // back, a mic that stopped, or a socket that stays closed.
  const hidden = useSyncExternalStore(subscribeVisibility, getHidden, getServerHidden);
  const micEnded = mic.status === "error";
  const micMuted = mic.muted;
  const socketOpen = connection.status === "open";
  const socketCode = connection.status === "reconnecting" ? (connection.code ?? null) : null;
  const wakeLockHeld = wakeLock === "held";
  useEffect(() => {
    if (gameId === null) return;
    const watch = watchRef.current;
    if (watchGameRef.current !== gameId) {
      watchGameRef.current = gameId;
      watch.reset();
      idleRef.current.reset();
    }
    const tick = () => {
      const now = Date.now();
      // The idle stop first: when it says stop, the mic goes off, which closes
      // the socket, lets the wake lock go and takes the alarm down, so the
      // alarm is not asked anything this time round.
      const idle = idleRef.current.update({ listening: micOn, lastWordsAt: lastWordsAtRef.current }, now);
      if (idle) {
        if (keep) logWriter().push({ kind: "connection", gameId, at: now, event: "idle_stop", idle: idle.reason, ms: Math.round(idle.ms) });
        setIdleStop(idle.reason);
        wantListenRef.current = false;
        if (micOn) mic.toggle();
        return;
      }
      const out = watch.update(
        {
          // A mic that ended while the announcer meant to listen still counts as
          // listening, or the mic_ended alarm could never fire (audit, Nov 1).
          listening: micOn || (micEnded && wantListenRef.current),
          lastWordsAt: lastWordsAtRef.current,
          lastLevelAt: lastLevelAtRef.current,
          speechDb: speechDbRef.current,
          micEnded,
          micMuted,
          socketOpen,
          socketCode,
          hidden,
          wakeLockHeld,
        },
        now,
      );
      if (out.events.length > 0 && keep) {
        const log = logWriter();
        for (const event of out.events) log.push({ kind: "connection", gameId, at: now, ...event });
      }
      if (out.raised) playAlarmTone(mic.graph?.context ?? null);
      // The same object while it stays up, so React skips the no-change ticks.
      setAlarm(out.alarm);
      if (out.reconnect) {
        if (out.reconnect.micFirst) mic.restart();
        else connection.reconnect(`Not hearing you: ${out.alarm ? ALARM_WORDS[out.alarm.reason] : "trying again"}`);
      }
    };
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, WATCH_TICK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
    // mic and connection are new objects every render; the inputs that matter are listed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, micOn, micEnded, micMuted, socketOpen, socketCode, hidden, wakeLockHeld]);

  // How long the mic was actually open, across every start, stop and
  // reconnect. Counted on the status changing rather than on a timer.
  useEffect(() => {
    if (endingRef.current) return;
    if (micOn) {
      if (micOnSinceRef.current !== null) return;
      micOnSinceRef.current = Date.now();
      const soFar = countsRef.current.micSeconds;
      if (keep) afterPaint(() => track("game.mic_started", { seconds: soFar }));
      return;
    }
    const since = micOnSinceRef.current;
    micOnSinceRef.current = null;
    if (since === null) return;
    const stretch = Math.round((Date.now() - since) / 1000);
    bump((counts) => countMicStretch(counts, stretch));
    const total = countsRef.current.micSeconds;
    if (keep) afterPaint(() => track("game.mic_stopped", { seconds: stretch, total_seconds: total }));
    // bump reads the current game through its closure and changes every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [micOn]);

  // Every drop into reconnecting is one reconnect. The socket can sit in that
  // state across several attempts, so only the transition into it counts.
  useEffect(() => {
    const reconnecting = connection.status === "reconnecting";
    if (reconnecting && !reconnectingRef.current) bump(countReconnect);
    reconnectingRef.current = reconnecting;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connection.status]);

  const onRefreshed = (changes: number) => {
    bump(countRefresh);
    // The alert strip says so, until it is closed.
    setRosterChanged(changes);
    setHiddenAlerts((hidden) => new Set([...hidden].filter((kind) => kind !== "roster")));
    afterPaint(() => track("names.roster_refreshed", { changes }));
    // The host's fixes reach his guests (Nov 15): their laptops refresh too.
    if (booth?.role === "host") booth.send({ kind: "refresh" });
  };

  /**
   * The game is over: stop the mic, write the counts, keep the log, and go back
   * to the menu. Outside the hot path in every sense, on a confirmed click.
   */
  const finishGame = async (hostEnded = false) => {
    if (!game || endingRef.current || practice) return;
    setEnding(true);
    endingRef.current = true;
    wantListenRef.current = false;
    if (micOn) mic.toggle();

    const open = micOnSinceRef.current;
    micOnSinceRef.current = null;
    const final = open === null ? countsRef.current : countMicStretch(countsRef.current, (Date.now() - open) / 1000);
    await logWriter().flush();
    await endGame(game, final);
    // The feedback goes on the game's row, so a game whose row never wrote has nothing to attach it to.
    if (game.recorded) setFinished({ gameId: game.gameId, title: gameTitle(game), ...(hostEnded ? { note: "Host ended the game." } : {}) });
    else router.replace("/home");
  };

  // Booth partners (Nov 15): what the other laptops say. Cards go straight
  // onto the screen; the rest is the host refreshing the rosters, ending the
  // game, or taking this laptop out of the booth. No dependency array: the
  // handler closes over the current screen, like the keys below.
  useEffect(() => {
    if (!booth) return;
    return booth.listen((message: BoothMessage) => {
      if (message.type === "card") handleRemote(message.from, message);
      else if (message.type === "hello" || message.type === "members") {
        // How many partners are connected, not counting this laptop. A change is news for the alert strip.
        const others = message.members.filter((member) => member.online).length - 1;
        const before = partnersOnlineRef.current;
        partnersOnlineRef.current = others;
        if (before !== null && others !== before) {
          setPartnerNews(others > before ? "in" : "out");
          setHiddenAlerts((hidden) => new Set([...hidden].filter((kind) => kind !== "partner_in" && kind !== "partner_out")));
        }
      } else if (message.type === "refresh" && booth.role === "guest") setRefreshAsked((n) => n + 1);
      // The host ended the game: this guest's game ends with it, his own counts saved as if he had pressed End game.
      else if (message.type === "ended" && booth.role === "guest") void finishGame(true);
      else if (message.type === "removed") setBoothNotice("removed");
    });
  });

  const toggleListening = () => {
    setTranscript(EMPTY_TRANSCRIPT);
    setIdleStop(null);
    const turningOn = !(mic.status === "on" || mic.status === "starting");
    wantListenRef.current = turningOn;
    // After the mic ended on its own, its device may be gone: restart() tries it
    // and falls back to the browser's default, where toggle() would only fail
    // with "the selected input device is not available" (audit, Nov 1).
    if (mic.status === "error") mic.restart();
    else mic.toggle();
  };

  const transcriptionDown =
    hasApiKey && micOn && (connection.status === "reconnecting" || connection.status === "failed");
  const micStarting = mic.status === "starting";

  // The game is over and its counts are written. Before the menu, one card.
  if (finished) {
    return <FeedbackCard gameId={finished.gameId} title={finished.title} note={finished.note} onDone={() => router.replace("/home")} />;
  }

  // Every hook above runs either way, so this return is safe. It shows for one
  // frame on a reload, while the effect above reads storage and redirects.
  if (game === null || teams === null) {
    return (
      <div className={`sb flex items-center justify-center bg-sb-paper ${fill === "box" ? "h-full" : "h-dvh"}`}>
        <p className="m-0 font-sb-cond text-2xl font-bold">Loading the game…</p>
      </div>
    );
  }

  // Everything that could be said in the alert strip right now. Only the most
  // important one shows (lib/board/alerts.ts). None of this is on the hot path.
  const active: BoardAlert[] = [];
  if (!hasApiKey) active.push(ALERTS.noKey());
  if (!online) active.push(ALERTS.offline());
  if (micEnded) active.push(ALERTS.micError());
  if (transcriptionDown && connection.status === "failed") active.push(ALERTS.failed(speechFailureMessage(connection.reason)));
  else if (transcriptionDown) active.push(ALERTS.reconnecting());
  if (alarm) active.push(ALERTS.notHearing(`${ALARM_WORDS[alarm.reason][0].toUpperCase()}${ALARM_WORDS[alarm.reason].slice(1)}.`));
  if (micOn && tooQuiet) active.push(ALERTS.quiet());
  if (idleStop && !micOn) active.push(ALERTS.idle(IDLE_WORDS[idleStop]));
  else if (hasApiKey && !micOn && !micStarting && !micEnded) active.push(ALERTS.notListening());
  if (fullScreen.leftFullScreen) active.push(ALERTS.fullScreen());
  if (boothNotice === "removed") active.push(ALERTS.removed());
  if (partnerNews === "in") active.push(ALERTS.partnerIn("A booth partner"));
  if (partnerNews === "out") active.push(ALERTS.partnerOut("A booth partner"));
  if (rosterChanged !== null) active.push(ALERTS.roster(rosterChanged));
  if (booth?.role === "guest") active.push(ALERTS.guest("the host's"));
  if (micOn && (wakeLock === "denied" || wakeLock === "unsupported")) active.push(ALERTS.sleep());
  const alert = pickAlert(active, hiddenAlerts);

  const status: BoardStatus = transcriptionDown || alarm ? "reconnecting" : micOn ? "listening" : "idle";

  const onAlertAction = (action: AlertAction) => {
    if (action === "mic") setMenuOpen(true);
    else if (action === "listen") toggleListening();
    else if (action === "full_screen") fullScreen.enter();
  };
  const hideAlert = (closed: BoardAlert) => {
    // Leaving full screen is news about one moment. Closing it forgets that moment, so the next time shows again.
    if (closed.kind === "full_screen") {
      fullScreen.forgetLeft();
      return;
    }
    setHiddenAlerts((hidden) => new Set([...hidden, closed.kind]));
    // News is said once. Closing it forgets it, so the next one shows.
    if (closed.kind === "partner_in" || closed.kind === "partner_out") setPartnerNews(null);
    if (closed.kind === "roster") setRosterChanged(null);
  };

  // A guest's End ends his own game only; the host's ends it for the whole booth (Nov 15).
  const endsForBooth = booth?.role === "host" && booth.state().members.length > 1;

  const menu = (
    <>
      <MenuGroup title="MIC">
        <DevicePicker devices={mic.devices} labelsHidden={mic.labelsHidden} value={mic.deviceId} activeLabel={mic.activeLabel} onChange={mic.selectDevice} />
        <MicSource source={mic.source} onChange={mic.selectSource} level={mic.status === "on" ? level : null} />
        <LevelMeter analyser={mic.graph?.analyser ?? null} />
        <ScreenAwake state={wakeLock} />
      </MenuGroup>
      {!practice && (
        <MenuGroup title="ROSTERS">
          <RefreshRosters game={game} onRefreshed={onRefreshed} asked={refreshAsked} />
        </MenuGroup>
      )}
      {(boothStatus || boothMenu) && (
        <MenuGroup title="BOOTH">
          {boothStatus}
          {boothMenu}
        </MenuGroup>
      )}
      {!practice && (
        <MenuGroup title="THIS GAME">
          {!game.recorded && <p className="m-0 text-sm font-semibold text-sb-warn">This game&apos;s counts are not being saved.</p>}
          <ShareToggle gameId={game.gameId} />
        </MenuGroup>
      )}
      <BoardKeys flip={game.sport === "football"} />
      <nav aria-label="Leave the board" className="flex items-center gap-5 text-sm">
        {!practice && (
          <Link href={`/games/${encodeURIComponent(game.gameId)}/mic-check`} className="text-sb-ink underline">
            Mic check
          </Link>
        )}
        <Link href="/games" className="text-sb-ink underline">
          Games
        </Link>
        <Link href="/home" className="text-sb-ink underline">
          Home
        </Link>
        <SignOutButton />
      </nav>
    </>
  );

  return (
    <div className={`sb bg-white ${fill === "box" ? "h-full" : "h-dvh"}`}>
      <GameBoard
        ref={boardRef}
        players={boardPlayers}
        teams={teams}
        sport={game.sport}
        template={template}
        homeSide={homeSide}
        seat={seat}
        fs={fs}
        schedules={schedules}
        practice={practice?.rail}
        title={gameTitle(game)}
        status={status}
        listening={micOn || micStarting}
        listenDisabled={!hasApiKey}
        onListen={toggleListening}
        tab={tab}
        onTab={setTab}
        alert={alert}
        onAlertAction={onAlertAction}
        onHideAlert={hideAlert}
        isFullScreen={fullScreen.isFull}
        onFullScreen={fullScreen.toggle}
        onEndGame={practice ? undefined : () => setAskEnd(true)}
        ending={ending}
        menuOpen={menuOpen}
        onMenuOpen={setMenuOpen}
        menu={menu}
        onPick={openByTap}
        onCloseNewest={() => takeDown(0, "x")}
        footer={<TranscriptLine transcript={transcript} />}
      />

      <ConfirmModal
        open={askEnd}
        band="END GAME"
        title="End this game?"
        confirmLabel="End game"
        onConfirm={() => void finishGame()}
        onClose={() => setAskEnd(false)}
      >
        The counts are saved and the board closes.{endsForBooth ? " It ends the game for your booth partners too." : ""} The game log stays in this
        browser.
      </ConfirmModal>
    </div>
  );
}
