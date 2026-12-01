import { MAX_LINES } from "@/lib/board/boardPlayer";
import type { PracticeName } from "@/lib/board/types";
import { assembleGame, buildSnapshot, type GamePlayerRow, type GameRosterRow } from "@/lib/game/buildGame";
import type { GameSnapshot } from "@/lib/game/snapshot";
import { PRACTICE_PLAYERS, type PracticePlayer } from "./players";

// =============================================================================
// The practice game (docs/SPEC.md section 7): the same live board, the same
// mic, Deepgram and matcher, with two made-up teams and a short list of names
// to read out loud. It is built here in the browser from the players in
// ./players.ts. Nothing about it is saved, counted or logged.
// =============================================================================

export const PRACTICE_GAME_ID = "practice";

const AWAY: GameRosterRow = { id: "practice-vr", school: "Valley Ridge", mascot: null, sport: "football", primary_color: "#1B2A4A" };
const HOME: GameRosterRow = { id: "practice-hp", school: "Harbor Prep", mascot: null, sport: "football", primary_color: "#6E1A2B" };

const rowId = (player: PracticePlayer) => `practice-${player.team}${player.no}`;

function toRow(player: PracticePlayer): GamePlayerRow {
  return {
    id: rowId(player),
    roster_id: player.team === "vr" ? AWAY.id : HOME.id,
    jersey: player.no,
    first_name: player.first,
    last_name: player.last,
    position: player.pos,
    grade: player.grade || null,
    height: player.height || null,
    weight: player.weight || null,
    pronunciations: player.pron ? [player.pron] : [],
    facts: player.tag ? [player.tag] : [],
    spoken_forms: [],
    spot_mode: "normal",
    season_stats: null,
    season_lines: [],
    stats_as_of: null,
  };
}

/** The names in the practice rail, and whose box each one opens. */
export const PRACTICE_NAMES: readonly PracticeName[] = [
  { key: "practice-vr22", name: "Castellano" },
  { key: "practice-vr7", name: "Whitford" },
  { key: "practice-hp11", name: "Okonkwo" },
  { key: "practice-hp2", name: "Lindqvist" },
  { key: "practice-vr14", name: "Pemberton" },
];

/** The practice game, built the way a real one is at Start (lib/game/buildGame.ts). */
export function buildPracticeGame(): GameSnapshot {
  const assembled = assembleGame(HOME, AWAY, PRACTICE_PLAYERS.map(toRow));
  const snapshot = buildSnapshot(
    // The name boost is sent unchecked, so only the front of the list goes: enough for practice, and never refused.
    { ...assembled, keyterm: { kind: "unchecked", message: "" } },
    { wearing: { home: null, away: null }, keytermBoost: true, gameId: PRACTICE_GAME_ID, recorded: false },
  );
  // The sample players' stat lines are written out by hand, not worked out from numbers, so they go on the board as they are.
  const sample = new Map(PRACTICE_PLAYERS.map((player) => [rowId(player), player]));
  return {
    ...snapshot,
    board: (snapshot.board ?? []).map((player) => {
      const from = sample.get(player.key);
      return from ? { ...player, lines: from.lines.slice(0, MAX_LINES), starter: from.starter } : player;
    }),
  };
}
