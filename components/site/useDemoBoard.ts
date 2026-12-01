"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BoardHandle } from "@/components/board/GameBoard";
import type { BoardTab } from "@/components/board/BoardTopBar";
import { boardPlayersOf, boardTeams, linkPlayers } from "@/lib/board/boardGame";
import { canListen, startListening, type SpeechSession } from "@/lib/demo/webSpeech";
import type { DeepgramResults } from "@/lib/deepgram/config";
import { BoothScreen } from "@/lib/game/boothScreen";
import { SpotterEngine } from "@/lib/matching/SpotterEngine";
import { buildPracticeGame } from "@/lib/practice/practiceGame";
import { isSport } from "@/lib/rosters/types";
import type { WatchlistPlayer } from "@/lib/watchlist";

// =============================================================================
// The website demo's board (design: W-Home, W-Demo): the real board and the
// real matcher on two made-up teams, opened by a tap or by the browser's own
// speech recognition (lib/demo/webSpeech.ts).
//
// It is the live screen with everything about a real game left out: no
// account, no Deepgram, no log, no counts, no analytics. Nothing a visitor
// says or taps here is kept or sent anywhere by StatCast.
// =============================================================================

const NO_PLAYERS: readonly WatchlistPlayer[] = [];

export const DEMO_MESSAGES = {
  idle: "Mic off. Tap a name, or press Start listening.",
  listening: "Listening…",
  unsupported: "This browser has no speech recognition. Tap a name.",
  unavailable: "Mic unavailable. Tap a name.",
};

export function useDemoBoard() {
  const boardRef = useRef<BoardHandle>(null);
  const session = useRef<SpeechSession | null>(null);
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<BoardTab>("board");

  // Built once: the same made-up game practice mode uses.
  const game = useMemo(() => buildPracticeGame(), []);
  const players = useMemo(() => boardPlayersOf(game), [game]);
  const teams = useMemo(() => boardTeams(game), [game]);
  const links = useMemo(() => linkPlayers(game, players), [game, players]);
  const engine = useMemo(
    () => new SpotterEngine(game.watchlist, { sport: isSport(game.sport) ? game.sport : null, teamCues: game.teamCues }),
    [game],
  );
  const screen = useMemo(() => new BoothScreen(game.watchlist), [game]);

  /** Tells the board which boxes are open, newest first. `named`: the players a voice just named. */
  const show = useCallback(
    (named: readonly WatchlistPlayer[] = NO_PLAYERS) => {
      const keyOf = (player: WatchlistPlayer) => links.keyOf.get(player);
      const keys = screen.players().map(keyOf).filter((key): key is string => key !== undefined);
      const namedKeys = named.map(keyOf).filter((key): key is string => key !== undefined);
      boardRef.current?.show(keys, new Map(), namedKeys);
    },
    [links, screen],
  );

  /** A tap on a box, a chip, or one of the names above the board. */
  const open = useCallback(
    (key: string) => {
      const player = links.playerOf.get(key);
      if (!player) return;
      screen.fromTap(player, Date.now());
      boardRef.current?.clearToast();
      show();
    },
    [links, screen, show],
  );

  /** The newest box's "Wrong player" button. */
  const closeNewest = useCallback(() => {
    const newest = screen.players()[0];
    const key = newest ? links.keyOf.get(newest) : undefined;
    const pick = screen.takeDown(0, Date.now());
    if (pick === null) return;
    if ("engineSlot" in pick) {
      const outcome = engine.markSlotWrong(pick.engineSlot);
      if (outcome.display) screen.fromEngine(outcome.display.players, outcome.rows, Date.now(), false);
    }
    show();
    if (key !== undefined) boardRef.current?.toastClosed(key);
  }, [engine, links, screen, show]);

  /** Closes everything, for the home page's slideshow. */
  const showOnly = useCallback(
    (keys: readonly string[]) => {
      boardRef.current?.show([...keys].reverse(), new Map(), []);
    },
    [],
  );

  const onHeard = useCallback(
    (results: DeepgramResults, heard: string) => {
      const outcome = engine.process(results, 1);
      const step = screen.fromEngine(outcome.display?.players, outcome.rows, Date.now());
      if (step.changed) show(step.up);
      if (heard) setMessage(`Heard: "${heard}"`);
    },
    [engine, screen, show],
  );

  const toggleListening = useCallback(() => {
    if (session.current) {
      session.current.stop();
      return;
    }
    if (!canListen()) {
      setMessage(DEMO_MESSAGES.unsupported);
      return;
    }
    const started = startListening({
      onResults: onHeard,
      onEnd: (why) => {
        session.current = null;
        setListening(false);
        // Stopped on purpose: the line goes back to saying the mic is off.
        setMessage(why === "error" ? DEMO_MESSAGES.unavailable : "");
      },
    });
    if (!started) {
      setMessage(DEMO_MESSAGES.unavailable);
      return;
    }
    session.current = started;
    setListening(true);
    setMessage(DEMO_MESSAGES.listening);
  }, [onHeard]);

  // Leaving the page turns the mic off.
  useEffect(() => () => session.current?.stop(), []);

  return { boardRef, game, players, teams, tab, setTab, listening, message, open, closeNewest, showOnly, toggleListening };
}
