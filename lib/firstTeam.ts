import { cleanCards, type PlayerExtra, type TeamCard } from "@/lib/yourBoard/contents";
import { joinExtras } from "./upload/extras";
import { currentSeason, MASCOT_MAX, TEAM_NAME_MAX, cleanTeamName, type BoardPlayer, type FirstBoard } from "./firstBoard";
import { SPORTS, type SportCode } from "./onboarding";
import { MAX_STAT_LINE_CHARS, MAX_STAT_LINES } from "./players";
import { cleanColor, MAX_TEAM_STORYLINES } from "./teamNotes";
import { highSchoolFact, normalizeAnswer, type FileAnswer } from "./upload/normalize";
import { findProblems, sameSchool, statRowIsPlayer, type ReadFile } from "./upload/problems";
import { fromStatsNotes, withRoster } from "./rosterFromStats";
import type { Player, ScheduleGame, StatRow, StatTable } from "./upload/types";

// =============================================================================
// Onboarding screen 3: from what the upload engine read to the first team,
// its players, their stat lines, its schedule and its board. Pure, so it's
// tested without a database; lib/server/firstTeam.ts saves what it plans.
// What comes back from the browser is checked again here (normalizeAnswer),
// since the server keeps nothing between the read and the save (TECH_RULES 3).
// =============================================================================

export type TeamChoice = {
  name: string;
  mascot: string;
  sport: SportCode;
  season: string;
  /** Picked by the announcer, or as the file said. */ color?: string;
};

/** { facts } for a player whose file gave a high school, else nothing (the key stays absent). */
function highSchoolFacts(name: string | null): { facts?: string[] } {
  const fact = highSchoolFact(name);
  return fact ? { facts: [fact] } : {};
}

/** A player as save_roster takes them (db/migrations/0038). */
export interface RosterPlayerRow {
  jersey: string | null;
  first_name: string | null;
  last_name: string;
  position: string | null;
  grade: string | null;
  height: string | null;
  weight: string | null;
  pronunciations: string[];
  /** Only when the file gave a high school (a college roster); absent leaves the facts alone. */
  facts?: string[];
  season_lines: string[];
  career_lines: string[];
  game_lines: GameLine[];
  hometown: string | null;
  bats: string | null;
  throws: string | null;
  /** What the person's own board said about them (0062). */
  extra: PlayerExtra | null;
}

/** One game's line for a player (0051): for season highs. date is "" when the file didn't give a full one. */
export interface GameLine {
  date: string;
  opponent: string;
  line: string;
}

/** A player's lines from an upload's stats tables, by scope. */
export interface PlayerLines {
  season_lines: string[];
  career_lines: string[];
  game_lines: GameLine[];
}

/** A game as set_schedule takes them (db/migrations/0020). */
export interface ScheduleRow {
  game_date: string;
  opponent: string;
  site: "H" | "A" | "N";
  team_score: number | null;
  opponent_score: number | null;
  is_league: boolean;
}

export interface FirstTeamPlan {
  /** primary_color only when the file gave one or the announcer picked it, so saving again never clears a color. */
  roster: { school: string; mascot: string; sport: SportCode; level: "varsity" | "jv" | "freshman" | null; season: string; primary_color?: string };
  players: RosterPlayerRow[];
  schedule: ScheduleRow[];
  /** The team's storylines and coach from the files (0050): an empty list and null when none had any. */
  storylines: string[];
  coach: string | null;
  /** The team's own boxes on the board it came from (0062). */
  cards: TeamCard[];
  board: FirstBoard;
}

export { MAX_STAT_LINE_CHARS, MAX_STAT_LINES };
/** TUNING: kept under 0051's caps (12 career lines; 60 game lines, 16,000 characters in all). */
export const MAX_CAREER_LINES = 12;
export const MAX_GAME_LINES = 60;
const MAX_GAME_LINES_CHARS = 15_000;
const MAX_OPPONENT_CHARS = 100;

export const noLines = (): PlayerLines => ({ season_lines: [], career_lines: [], game_lines: [] });

const isoDate = (date: string | null) => (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) ? date : "");

/** A table name a line can start with ("Rushing: YDS 112"): words only, so the storylines can tell which table a stat is from. */
const LINE_TABLE = /^[A-Za-z][A-Za-z /&-]{0,30}$/;

/** Puts one stats row's line on its player, by its table's scope. Past a scope's cap, the rest are left out. */
export function addStatLine(into: PlayerLines, table: StatTable, row: StatRow): void {
  if (table.scope === "game") {
    // The date and opponent say which game; the table's name (when it's a plain one, "Rushing") says which YDS.
    const name = table.name && LINE_TABLE.test(table.name) ? table.name : null;
    const line = statLine({ ...table, name }, row);
    if (!line || into.game_lines.length >= MAX_GAME_LINES) return;
    const game = { date: isoDate(row.date), opponent: (row.opponent ?? "").slice(0, MAX_OPPONENT_CHARS), line };
    if (JSON.stringify([...into.game_lines, game]).length > MAX_GAME_LINES_CHARS) return;
    into.game_lines.push(game);
    return;
  }
  const line = statLine(table, row);
  const lines = table.scope === "career" ? into.career_lines : into.season_lines;
  if (line && lines.length < (table.scope === "career" ? MAX_CAREER_LINES : MAX_STAT_LINES)) lines.push(line);
}
/** One game's key: its date and opponent as printed. Lines with no date can't be told apart. */
const gameKey = (game: GameLine) => (game.date ? `${game.date}|${game.opponent.toLowerCase().replace(/\s+/g, " ").trim()}` : null);

/**
 * A player's saved game lines with an upload's new ones: a game the upload
 * has replaces its saved lines, and the rest stay (a box score after a game
 * log adds a game, it doesn't wipe the log). New lines with no date can't be
 * matched to saved ones, so they replace them all. Newest first, within
 * 0051's caps.
 */
export function mergeGameLines(saved: readonly GameLine[], added: readonly GameLine[]): GameLine[] {
  if (added.length === 0) return [...saved];
  if (added.some((game) => !gameKey(game))) return [...added];
  const fresh = new Set(added.map(gameKey));
  const kept = saved.filter((game) => !fresh.has(gameKey(game)));
  const all = [...added, ...kept].sort((a, b) => b.date.localeCompare(a.date));
  const out: GameLine[] = [];
  for (const game of all) {
    if (out.length >= MAX_GAME_LINES || JSON.stringify([...out, game]).length > MAX_GAME_LINES_CHARS) break;
    out.push(game);
  }
  return out;
}
const MAX_SCHEDULE_GAMES = 80;
const MAX_NOTES_PER_KIND = 4;

const SPORT_CODES = new Set<string>(SPORTS.map((sport) => sport.code));

/** The team the person settled on, checked: null when it can't be used. */
export function cleanTeamChoice(input: unknown, now: Date = new Date()): TeamChoice | null {
  if (typeof input !== "object" || input === null) return null;
  const raw = input as Record<string, unknown>;
  const name = typeof raw.name === "string" ? cleanTeamName(raw.name) : "";
  const mascot = typeof raw.mascot === "string" ? raw.mascot.replace(/\s+/g, " ").trim() : "";
  const sport = typeof raw.sport === "string" && SPORT_CODES.has(raw.sport) ? (raw.sport as SportCode) : null;
  if (!name || !mascot || mascot.length > MASCOT_MAX || name.length > TEAM_NAME_MAX || !sport) return null;
  const season = typeof raw.season === "string" && /^\d{4}-\d{2}$/.test(raw.season) ? raw.season : currentSeason(now);
  const color = cleanColor(raw.color);
  return { name, mascot, sport, season, ...(color ? { color } : {}) };
}

/** The files the browser sends back, each checked like a fresh answer from the model. Anything that isn't one is dropped. */
export function cleanReadFiles(input: unknown): ReadFile[] {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 11).flatMap((file, i): ReadFile[] => {
    if (typeof file !== "object" || file === null) return [];
    const raw = file as Record<string, unknown>;
    const team = typeof raw.team === "object" && raw.team !== null ? (raw.team as Record<string, unknown>) : {};
    // The engine answers sportCode; the model's own field is sport_code.
    const answer = normalizeAnswer({ ...raw, team: { ...team, sport_code: team.sportCode ?? team.sport_code } });
    const index = typeof raw.index === "number" && Number.isInteger(raw.index) ? raw.index : i;
    return answer ? [{ index, answer }] : [];
  });
}

export type PlanResult = { ok: true; plan: FirstTeamPlan } | { ok: false; code: "no_roster" };

/**
 * The first team from what was read. The roster is the first file that has
 * one (a team is one school and one sport: BUILD_PROGRESS). Files about
 * another team aren't used. With no roster, the stats' own players start the
 * team. `unread` is how many files couldn't be read.
 */
export function planFirstTeam(choice: TeamChoice, read: readonly ReadFile[], unread = 0): PlanResult {
  const { files, made } = withRoster(read);
  const problems = findProblems(files);
  const otherTeam = new Set(problems.flatMap((problem) => (problem.code === "different_team" ? problem.files : [])));
  const usable = files.filter((file) => !otherTeam.has(file.index));
  const rosters = usable.filter((file) => file.answer.kinds.includes("roster") && file.answer.players.length > 0);
  const rosterFile = rosters[0];
  if (!rosterFile) return { ok: false, code: "no_roster" };
  const roster = rosterFile.answer;

  // Stat lines: every stats row from the usable files, on the player it belongs to.
  const lines: PlayerLines[] = roster.players.map(noLines);
  const notOnRoster: StatRow[] = [];
  for (const file of usable) {
    for (const table of file.answer.stats) {
      for (const row of table.rows) {
        const i = playerFor(roster.players, row);
        if (i < 0) notOnRoster.push(row);
        else addStatLine(lines[i], table, row);
      }
    }
  }

  const extras = playerExtras(roster.players, usable);
  const flags = playerFlags(roster.players, rosterFile.index, problems);
  const players: RosterPlayerRow[] = roster.players.map((player, i) => ({
    jersey: player.number,
    // A one-name player ("Neymar") is saved as a last name only.
    first_name: player.last ? player.first || null : null,
    last_name: player.last || player.first,
    position: player.position,
    grade: player.grade,
    height: player.height,
    weight: player.weight,
    pronunciations: player.pronunciation ? [player.pronunciation] : [],
    ...highSchoolFacts(player.highSchool),
    ...lines[i],
    ...NO_EXTRAS,
    ...extras.get(i),
  }));

  const { schedule, gamesLeftOut } = scheduleFrom(usable, () => choice.season);

  const board: FirstBoard = {
    name: choice.name,
    mascot: choice.mascot,
    sport: choice.sport,
    season: choice.season,
    players: roster.players.map((player, i): BoardPlayer => ({
      number: player.number,
      first: player.first,
      last: player.last,
      position: player.position,
      grade: player.grade,
      height: player.height,
      weight: player.weight,
      statLine: lines[i].season_lines[0] ?? null,
      flag: flags[i],
    })),
    notes: [
      ...(made ? fromStatsNotes(roster.players) : []),
      ...boardNotes({ problems, rosterFile, notOnRoster, otherTeamFiles: otherTeam.size, unread, gamesLeftOut }),
      ...missedNotes(usable),
      ...(rosters.length > 1
        ? [`Only the first roster was used. ${rosters.length - 1 === 1 ? "The other one wasn't" : `The other ${rosters.length - 1} weren't`}.`]
        : []),
    ],
  };

  const color = choice.color ?? roster.team.color;
  const level = roster.team.level === "other" ? null : roster.team.level;
  const notes = teamNotes(usable);
  return {
    ok: true,
    plan: {
      roster: {
        school: choice.name,
        mascot: choice.mascot,
        sport: choice.sport,
        level,
        season: choice.season,
        ...(color ? { primary_color: color } : {}),
      },
      players,
      schedule,
      storylines: notes.storylines ?? [],
      coach: notes.coach,
      cards: notes.cards ?? [],
      board,
    },
  };
}

export const NO_EXTRAS = { hometown: null, bats: null, throws: null, extra: null };
export type PlayerExtras = Partial<Pick<RosterPlayerRow, "hometown" | "bats" | "throws" | "extra">>;

/** What the files say about each player beyond the roster and stats (0062), by their place in `players`: only what a file gave. */
export function playerExtras(players: Player[], files: readonly ReadFile[]): Map<number, PlayerExtras> {
  const found = new Map<number, PlayerExtras>();
  for (const row of files.flatMap((file) => file.answer.extras)) {
    const i = playerFor(players, row);
    if (i < 0) continue;
    const had = found.get(i) ?? {};
    const extra = joinExtras(had.extra ?? null, row.extra);
    const [hometown, bats, throws] = [had.hometown ?? row.hometown, had.bats ?? row.bats, had.throws ?? row.throws];
    found.set(i, { ...(hometown ? { hometown } : {}), ...(bats ? { bats } : {}), ...(throws ? { throws } : {}), ...(extra ? { extra } : {}) });
  }
  return found;
}

/** One line for each file whose notes didn't read, though the rest of it did. */
export const missedNotes = (files: readonly ReadFile[]): string[] => {
  const missed = files.filter((file) => file.answer.missedNotes).length;
  return missed
    ? [
        `The notes in ${missed === 1 ? "one file" : `${missed} files`} couldn't be read. If there were any, upload ${missed === 1 ? "it" : "them"} again to add them.`,
      ]
    : [];
};

/** The team's storylines, coach and boxes from the files that have them (Jed, Dec 3; Dec 28): every file's storylines in order, no repeats, up to 8; the first coach; every file's boxes. */
export function teamNotes(files: readonly ReadFile[]): { storylines: string[] | null; coach: string | null; cards: TeamCard[] | null } {
  const lines = [...new Set(files.flatMap((file) => file.answer.team.storylines))].slice(0, MAX_TEAM_STORYLINES);
  const cards = cleanCards(files.flatMap((file) => file.answer.cards));
  return {
    cards: cards.length > 0 ? cards : null,
    storylines: lines.length > 0 ? lines : null,
    coach: files.find((file) => file.answer.team.coach)?.answer.team.coach ?? null,
  };
}

/**
 * The roster player a stats row belongs to, or -1. When several match (two
 * brothers wearing #7), the one whose first name matches the row wins, so
 * neither gets the other's stats.
 */
export function playerFor(players: Player[], row: Pick<StatRow, "number" | "first" | "last">): number {
  const matches = players.flatMap((player, i) => (statRowIsPlayer(row, player) ? [i] : []));
  if (matches.length <= 1) return matches[0] ?? -1;
  const first = (row.first ?? "").toLowerCase();
  // #0 and #00 with one last name: the number as printed settles it when the first name doesn't.
  return matches.find((i) => players[i].first.toLowerCase() === first) ?? matches.find((i) => players[i].number === row.number) ?? matches[0];
}

/** "Rushing: ATT 88, YDS 455, TD 9": the printed cells only, never one worked out. */
export function statLine(table: StatTable, row: StatRow): string | null {
  const cells = table.columns.flatMap((column, c) => (row.values[c] !== null && column ? [`${column} ${row.values[c]}`] : []));
  if (cells.length === 0) return null;
  const line = `${table.name ? `${table.name}: ` : ""}${cells.join(", ")}`;
  return line.length <= MAX_STAT_LINE_CHARS ? line : `${line.slice(0, MAX_STAT_LINE_CHARS - 1).replace(/,[^,]*$/, "")}`;
}

/**
 * A game's date as YYYY-MM-DD, or null. A date with no year ("11/20", "Fri,
 * Jan 5") takes it from the season: August on is the season's first year, the
 * rest its second (MaxPreps prints no years).
 */
export function gameDate(printed: string | null, season: string): string | null {
  const text = printed?.trim() ?? "";
  const full = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const slashes = text.match(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?=$|[\s,])/);
  const words = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/i);
  const [year, month, day] = full
    ? [full[1], Number(full[2]), Number(full[3])]
    : slashes
      ? [slashes[3], Number(slashes[1]), Number(slashes[2])]
      : words
        ? [words[3], MONTHS.indexOf(words[1].toLowerCase()) + 1, Number(words[2])]
        : [undefined, 0, 0];
  const start = Number(season.slice(0, 4));
  const y = year ? (year.length === 2 ? 2000 + Number(year) : Number(year)) : start ? (month >= 8 ? start : start + 1) : 0;
  const date = `${String(y).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const parsed = new Date(`${date}T00:00:00Z`);
  // A day that isn't on the calendar (2/30) would roll over: refused.
  return y >= 1900 && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
}
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * A schedule game as the database keeps it, or nothing when the file left out
 * its date. One with no home or away mark (MaxPreps' "TBA" tournament games) is
 * kept as a neutral site (Jed, Dec 7: "those need to upload and be saved").
 */
export function scheduleRow(game: ScheduleGame, season: string): ScheduleRow[] {
  const date = gameDate(game.date, season);
  if (!date) return [];
  const score = parseScore(game.score);
  return [
    {
      game_date: date,
      opponent: game.opponent.slice(0, 100),
      site: game.site === "home" ? "H" : game.site === "away" ? "A" : "N",
      team_score: score?.team ?? null,
      opponent_score: score?.opponent ?? null,
      is_league: game.league === true,
    },
  ];
}

/** The season a date is in, by the year it starts: a season runs August through July. */
const seasonOf = (date: string) => Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) >= 8 ? 0 : 1);

/**
 * Whether a list of games played is this schedule's own season: most of the schedule's games in that stretch are on
 * it. An old sheet with no year on its dates reads as this year's, and its scores would go on games not played yet.
 */
function sameGames(all: readonly ScheduleRow[], played: readonly ScheduleRow[]): boolean {
  const days = new Set(played.map((game) => game.game_date));
  const sorted = [...days].sort();
  const during = all.filter((game) => game.game_date >= sorted[0] && game.game_date <= sorted[sorted.length - 1]);
  return during.length === 0 || during.filter((game) => days.has(game.game_date)).length * 2 >= during.length;
}

/** Two lists of one team's games as one: the first's games and names, with what only the second says filled in. `newer`: the second's scores are the ones to believe. */
function joinGames(all: readonly ScheduleRow[], more: readonly ScheduleRow[], newer: boolean): ScheduleRow[] {
  const out = all.map((game) => ({ ...game }));
  const used = new Set<number>();
  const free = (date: string) => out.flatMap((g, i) => (i < all.length && g.game_date === date && !used.has(i) ? [i] : []));
  const placed = new Map<ScheduleRow, number>();
  // Names first: with two games on a day, one name that's written another way can't take the other game's place.
  for (const game of more) {
    const at = free(game.game_date).find((i) => sameSchool(out[i].opponent, game.opponent));
    if (at === undefined) continue;
    placed.set(game, at);
    used.add(at);
  }
  for (const game of more) {
    // One school's name is written many ways ("SAINT VINCENT", "Buffalo St."), so a day's one game is the same game under any name.
    const sameDay = placed.has(game) ? [] : free(game.game_date);
    // Which of them it is can't be told: a score on the wrong opponent is worse than none.
    if (sameDay.length && (sameDay.length > 1 || more.filter((g) => g.game_date === game.game_date && !placed.has(g)).length > 1)) continue;
    // A game that was moved: the same opponent within ten days, not played on the day it was set for.
    const moved = out.findIndex(
      (g, i) =>
        i < all.length &&
        !used.has(i) &&
        g.team_score === null &&
        game.team_score !== null &&
        Math.abs(Date.parse(g.game_date) - Date.parse(game.game_date)) <= 10 * 86_400_000 &&
        sameSchool(g.opponent, game.opponent),
    );
    const at = placed.get(game) ?? sameDay[0] ?? (moved < 0 ? undefined : moved);
    if (at === undefined) {
      out.push(game);
      continue;
    }
    placed.set(game, at);
    used.add(at);
    const had = out[at];
    const scored = had.team_score !== null && !(newer && game.team_score !== null);
    out[at] = {
      ...had,
      game_date: had.team_score !== null || game.team_score === null ? had.game_date : game.game_date,
      team_score: scored ? had.team_score : game.team_score,
      opponent_score: scored ? had.opponent_score : game.opponent_score,
      is_league: had.is_league || game.is_league,
    };
  }
  return out.sort((a, b) => a.game_date.localeCompare(b.game_date));
}

/**
 * The games in the files, as one schedule. A stats sheet lists the games already played, so on its own it never
 * stands in for the season (Jed, Dec 29: the next games were lost): it adds to the schedule file it came with, or to
 * the one already saved.
 */
export function scheduleFrom(
  files: readonly ReadFile[],
  seasonFor: (file: ReadFile) => string,
  saved: readonly ScheduleRow[] = [],
): { schedule: ScheduleRow[]; gamesLeftOut: number } {
  let gamesLeftOut = 0;
  // One printout can have the stats and the whole season: with games still to come on it, it's the schedule.
  const toCome = (rows: readonly ScheduleRow[]) => {
    const last = rows.reduce((day, row) => (row.team_score !== null && row.game_date > day ? row.game_date : day), "");
    return rows.filter((row) => row.team_score === null && row.game_date > last).length > 1;
  };
  const read = files.flatMap((file) => {
    const games = file.answer.schedule.slice(0, MAX_SCHEDULE_GAMES);
    const rows = games.flatMap((game) => scheduleRow(game, seasonFor(file)));
    gamesLeftOut += games.length - rows.length;
    return rows.length ? [{ rows, whole: !file.answer.kinds.includes("stats") || toCome(rows) }] : [];
  });
  if (!read.length) return { schedule: [], gamesLeftOut };
  const season = Math.max(...read.flatMap(({ rows }) => rows.map((row) => seasonOf(row.game_date))));
  // Last season's games never go in with this season's.
  const lists = read.filter(({ rows }) => rows.some((row) => seasonOf(row.game_date) === season));
  // Last season's stats say nothing about this season's games.
  const whole = lists.some((list) => list.whole);
  if (!whole && saved.some((row) => seasonOf(row.game_date) > season)) return { schedule: [], gamesLeftOut };
  const kept = whole ? [] : saved.filter((row) => seasonOf(row.game_date) === season);
  const [first, ...others] = [...(kept.length ? [{ rows: [...kept], whole: true }] : []), ...lists].sort(
    (a, b) => Number(b.whole) - Number(a.whole) || b.rows.length - a.rows.length,
  );
  const joined = others
    .filter((list) => list.whole || !first.whole || sameGames(first.rows, list.rows))
    .reduce((all, { rows }) => joinGames(all, rows, kept.length > 0), first.rows);
  return { schedule: joined.slice(0, MAX_SCHEDULE_GAMES), gamesLeftOut };
}

/**
 * "W 35-14", "(L) 45 - 22", "L, 74-52", "W34-21", a forfeit "(FFW) 31 - 6"
 * (the winner's score is printed first): this team's score and the opponent's.
 */
export function parseScore(score: string | null): { team: number; opponent: number } | null {
  const match = score?.match(/(?:^|[^A-Za-z])(?:FF)?([WLT])(?![A-Za-z])\)?[\s,]*(\d{1,3})\s*-\s*(\d{1,3})/i);
  if (!match) return null;
  const [high, low] = [Math.max(Number(match[2]), Number(match[3])), Math.min(Number(match[2]), Number(match[3]))];
  const result = match[1].toUpperCase();
  if (result === "W") return { team: high, opponent: low };
  if (result === "L") return { team: low, opponent: high };
  return { team: Number(match[2]), opponent: Number(match[3]) };
}

const fullName = (player: Pick<Player, "first" | "last">) => `${player.first} ${player.last}`.trim();

function playerFlags(players: Player[], file: number, problems: ReturnType<typeof findProblems>): (string | null)[] {
  const flags: (string | null)[] = players.map(() => null);
  for (const problem of problems) {
    if (problem.code === "duplicate_number") {
      const mine = problem.players.filter((ref) => ref.file === file).map((ref) => ref.player);
      for (const i of mine) {
        const others = mine.filter((j) => j !== i).map((j) => fullName(players[j]));
        flags[i] = `Shares #${problem.number} with ${others.join(" and ")}`;
      }
    }
    if (problem.code === "unsure_name" && problem.player.file === file && !flags[problem.player.player]) {
      flags[problem.player.player] = "Name was hard to read: check the spelling";
    }
  }
  return flags;
}

function boardNotes({
  problems,
  rosterFile,
  notOnRoster,
  otherTeamFiles,
  unread,
  gamesLeftOut,
}: {
  problems: ReturnType<typeof findProblems>;
  rosterFile: ReadFile;
  notOnRoster: StatRow[];
  otherTeamFiles: number;
  unread: number;
  gamesLeftOut: number;
}): string[] {
  const notes: string[] = [];
  for (const row of notOnRoster.slice(0, MAX_NOTES_PER_KIND)) {
    const who = [row.number ? `#${row.number}` : null, [row.first, row.last].filter(Boolean).join(" ")].filter(Boolean).join(" ");
    notes.push(`${who} is in the stats but not on the roster.`);
  }
  if (notOnRoster.length > MAX_NOTES_PER_KIND) notes.push(`${notOnRoster.length - MAX_NOTES_PER_KIND} more names in the stats aren't on the roster.`);

  const shared = problems.filter((problem) => problem.code === "duplicate_number" && problem.players.some((ref) => ref.file === rosterFile.index));
  for (const problem of shared.slice(0, MAX_NOTES_PER_KIND)) {
    if (problem.code === "duplicate_number") notes.push(`${problem.players.length === 2 ? "Two" : problem.players.length} players wear #${problem.number}.`);
  }

  const unsure = problems.flatMap((problem) => (problem.code === "unsure_name" && problem.player.file === rosterFile.index ? [problem.player.player] : []));
  if (unsure.length === 1) {
    const player = rosterFile.answer.players[unsure[0]];
    notes.push(`One name was hard to read${player.number ? `: #${player.number}` : ""}.`);
  } else if (unsure.length > 1) notes.push(`${unsure.length} names were hard to read. They're marked on the board.`);

  if (problems.some((problem) => problem.code === "level_mismatch")) notes.push("These files mix JV and varsity. The team uses the roster's level.");
  if (otherTeamFiles > 0)
    notes.push(
      otherTeamFiles === 1
        ? "One file looks like it's for another team, so it wasn't used."
        : `${otherTeamFiles} files look like they're for another team, so they weren't used.`,
    );
  if (unread > 0) notes.push(unread === 1 ? "One file couldn't be read." : `${unread} files couldn't be read.`);
  if (gamesLeftOut > 0)
    notes.push(`${gamesLeftOut === 1 ? "One game wasn't" : `${gamesLeftOut} games weren't`} saved to the schedule: the file didn't give a date.`);
  return notes;
}

export type { FileAnswer };
