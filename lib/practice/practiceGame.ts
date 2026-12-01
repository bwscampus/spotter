import { MAX_LINES } from "@/lib/board/boardPlayer";
import type { PracticeName } from "@/lib/board/types";
import { assembleGame, buildSnapshot, type GamePlayerRow, type GameRosterRow } from "@/lib/game/buildGame";
import type { GameSnapshot } from "@/lib/game/snapshot";
import { PRACTICE_BASKETBALL_PLAYERS } from "./basketballPlayers";
import { PRACTICE_PLAYERS, type PracticePlayer } from "./players";

// =============================================================================
// The practice game (docs/SPEC.md section 7): the same live board, the same
// mic, Deepgram and matcher, with two made-up teams and a short list of names
// to read out loud, in football or basketball. It is built here in the browser from the players in
// ./players.ts. Nothing about it is saved, counted or logged.
// =============================================================================

export const PRACTICE_GAME_ID = "practice";

/** The sports practice can be run in. Anything else practises on the football teams. */
export type PracticeSport = "football" | "basketball";

export function practiceSport(sport: string | null | undefined): PracticeSport {
  return sport === "basketball" ? "basketball" : "football";
}

interface PracticeTeams {
  home: GameRosterRow;
  away: GameRosterRow;
  /** Which team code in the player list is the home team. */
  homeCode: PracticePlayer["team"];
  players: readonly PracticePlayer[];
  /** What comes before the team code and number in a player's key: "practice-" or "practice-b". */
  prefix: string;
}

const TEAMS: Record<PracticeSport, PracticeTeams> = {
  football: {
    away: { id: "practice-vr", school: "Valley Ridge", mascot: null, sport: "football", primary_color: "#1B2A4A" },
    home: { id: "practice-hp", school: "Harbor Prep", mascot: null, sport: "football", primary_color: "#6E1A2B" },
    homeCode: "hp",
    players: PRACTICE_PLAYERS,
    prefix: "practice-",
  },
  basketball: {
    away: { id: "practice-bvr", school: "Valley Ridge", mascot: null, sport: "basketball", primary_color: "#1B2A4A" },
    home: { id: "practice-bmv", school: "Mesa Verde", mascot: null, sport: "basketball", primary_color: "#1F5B3A" },
    homeCode: "mv",
    players: PRACTICE_BASKETBALL_PLAYERS,
    prefix: "practice-b",
  },
};

const rowId = (teams: PracticeTeams, player: PracticePlayer) => `${teams.prefix}${player.team}${player.no}`;

function toRow(teams: PracticeTeams, player: PracticePlayer): GamePlayerRow {
  return {
    id: rowId(teams, player),
    roster_id: player.team === teams.homeCode ? teams.home.id : teams.away.id,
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

const BASKETBALL_NAMES: readonly PracticeName[] = [
  { key: "practice-bmv00", name: "Villanueva" },
  { key: "practice-bmv21", name: "Mbatha" },
  { key: "practice-bvr00", name: "Pemberton" },
  { key: "practice-bvr0", name: "Abara" },
  { key: "practice-bmv5", name: "Fuentes" },
];

/** The practice rail's names for a sport. */
export function practiceNames(sport: PracticeSport = "football"): readonly PracticeName[] {
  return sport === "basketball" ? BASKETBALL_NAMES : PRACTICE_NAMES;
}

/** The practice game, built the way a real one is at Start (lib/game/buildGame.ts). */
export function buildPracticeGame(sport: PracticeSport = "football"): GameSnapshot {
  const teams = TEAMS[sport];
  const assembled = assembleGame(
    teams.home,
    teams.away,
    teams.players.map((player) => toRow(teams, player)),
  );
  const snapshot = buildSnapshot(
    // The name boost is sent unchecked, so only the front of the list goes: enough for practice, and never refused.
    { ...assembled, keyterm: { kind: "unchecked", message: "" } },
    { wearing: { home: null, away: null }, keytermBoost: true, gameId: PRACTICE_GAME_ID, recorded: false },
  );
  // The sample players' stat lines are written out by hand, not worked out from numbers, so they go on the board as they are.
  const sample = new Map(teams.players.map((player) => [rowId(teams, player), player]));
  return {
    ...snapshot,
    board: (snapshot.board ?? []).map((player) => {
      const from = sample.get(player.key);
      return from ? { ...player, lines: from.lines.slice(0, MAX_LINES), starter: from.starter } : player;
    }),
  };
}
