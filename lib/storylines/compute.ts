import type { GameLine } from "@/lib/firstTeam";
import { statItems, type ScheduleSource } from "@/lib/live/board";
import { readSeason } from "@/lib/live/prep/stats";
import { splitStoryline } from "./split";
import { STORY_KINDS, type StorySide, type Storyline, type StoryText } from "./types";
import { countWord, day, fit, hash, num, plain, possessive, source, support } from "./words";

// =============================================================================
// A game's storylines, worked out in code from the two teams' uploads (Phase
// 5, Jed, Dec 4). Nothing is written by AI and nothing comes from the web:
// every number is one an upload saved, and every headline is 8 words or fewer.
//
// - Team leaders, from the season stat lines.
// - Milestones in reach, from career totals (only when they were uploaded).
// - Season highs: a team's best score (its schedule), and its best single
//   game in a lead stat (game-by-game lines, when uploaded).
// - Win or loss streaks, and form: the last three games against the season.
// - Earlier and later meetings between the two, and shared opponents.
// - The team's own storylines from its uploads, split to a headline.
//
// Keys are stable for the same fact across uploads (the kind, its subject,
// the fact), so the announcer's pins, hides and edits stay with it.
// =============================================================================

export interface StoryPlayer {
  /** roster_players.id, now. */
  id: string;
  /** public.roster_player_identity(last_name, jersey): the same player across saves. */
  who: string;
  jersey: string | null;
  first: string | null;
  last: string;
  season: readonly string[];
  career: readonly string[];
  games: readonly GameLine[];
}

export interface StoryTeam {
  side: StorySide;
  school: string;
  mascot: string | null;
  players: readonly StoryPlayer[];
  schedule: readonly ScheduleSource[];
  /** The team's own storylines (0050). */
  storylines: readonly string[];
  /** When each was saved (0045, 0051), for the "From" line. */
  statsAt: string | null;
  scheduleAt: string | null;
  storylinesAt: string | null;
}

export interface StoryInput {
  sport: string;
  home: StoryTeam;
  away: StoryTeam;
  /** The game's date, "YYYY-MM-DD": what came before it has been played, and a meeting on it is this game. */
  date: string;
  /** The announcer's time zone, for upload dates. */
  timeZone?: string | null;
}

// -----------------------------------------------------------------------------
// Stats
// -----------------------------------------------------------------------------

/**
 * A stat worth a storyline in a sport. TUNING: which stats, in the order a
 * leader is worth saying, and the round career numbers worth reaching.
 */
interface Rule {
  id: string;
  /** "points": in "12 points from 1,000". */
  noun: string;
  /** Labels of the season total, as uploads print them. */
  total: readonly string[];
  /** Labels of a per-game average (basketball's PPG). A leader in an averaged stat leads by it. */
  perGame?: readonly string[];
  /** The stats table it's in, when its labels need one ("YDS" is in Rushing, Passing and Receiving). */
  table?: RegExp;
  /** Round career numbers, smallest first. */
  marks?: readonly number[];
}

const thousands = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
const GOALS = (marks: number[]): Rule => ({ id: "goals", noun: "goals", total: ["G", "GOALS"], marks });
const ASSISTS = (marks: number[]): Rule => ({ id: "assists", noun: "assists", total: ["A", "AST", "ASSISTS"], marks });

const RULES: Record<string, readonly Rule[]> = {
  basketball: [
    {
      id: "points",
      noun: "points",
      total: ["PTS", "POINTS", "TP"],
      perGame: ["PPG", "PTS/G", "PTS AVG", "TP AVG", "POINTS AVG"],
      marks: thousands(500, 3000, 500),
    },
    {
      id: "rebounds",
      noun: "rebounds",
      total: ["REB", "TOT", "TRB", "REBOUNDS"],
      perGame: ["RPG", "REB/G", "REB AVG", "TOT AVG", "TRB AVG"],
      marks: [500, 750, 1000, 1500],
    },
    { id: "assists", noun: "assists", total: ["AST", "A", "ASSISTS"], perGame: ["APG", "AST/G"], marks: [250, 500, 750, 1000] },
    { id: "steals", noun: "steals", total: ["STL", "ST", "STEALS"], perGame: ["SPG", "STL/G"], marks: [100, 200, 300] },
    { id: "blocks", noun: "blocks", total: ["BLK", "BS", "BLOCKS"], perGame: ["BPG", "BLK/G"], marks: [100, 200, 300] },
  ],
  football: [
    { id: "rush", noun: "rushing yards", total: ["YDS", "YARDS"], table: /rush/i, marks: thousands(1000, 6000, 1000) },
    { id: "pass", noun: "passing yards", total: ["YDS", "YARDS"], table: /pass/i, marks: thousands(1000, 10000, 1000) },
    { id: "rec", noun: "receiving yards", total: ["YDS", "YARDS"], table: /rec/i, marks: thousands(1000, 5000, 1000) },
    { id: "tackles", noun: "tackles", total: ["TOT", "TKL", "TACKLES"], table: /def|tackl/i, marks: [100, 200, 300, 400] },
    // A passing table's SCK is times sacked.
    { id: "sacks", noun: "sacks", total: ["SACKS", "SCK", "SK"], table: /def|tackl|sack/i, marks: [10, 20, 30, 40] },
  ],
  baseball: [
    { id: "hits", noun: "hits", total: ["H", "HITS"], table: /bat|hit|offen/i, marks: [100, 150, 200, 250] },
    // A pitcher's H, HR and SO are allowed or thrown: batting tables only for a batter's.
    { id: "hr", noun: "home runs", total: ["HR"], table: /bat|hit|offen/i, marks: [10, 20, 30, 40] },
    { id: "rbi", noun: "RBIs", total: ["RBI"], table: /bat|hit|offen/i, marks: [100, 150, 200] },
    { id: "strikeouts", noun: "strikeouts", total: ["SO", "K"], table: /pitch/i, marks: [100, 200, 300, 400] },
  ],
  soccer: [GOALS([25, 50, 75, 100]), ASSISTS([25, 50])],
  lacrosse: [GOALS([50, 100, 150, 200]), ASSISTS([50, 100])],
  water_polo: [GOALS([50, 100, 150, 200]), ASSISTS([50, 100])],
  ice_hockey: [GOALS([25, 50, 75, 100]), ASSISTS([25, 50, 75]), { id: "points", noun: "points", total: ["PTS", "P"], marks: [50, 100, 150] }],
  volleyball: [
    { id: "kills", noun: "kills", total: ["K", "KILLS"], perGame: ["K/S", "KPS"], marks: [500, 1000, 1500, 2000] },
    { id: "digs", noun: "digs", total: ["D", "DIG", "DIGS"], perGame: ["D/S", "DPS"], marks: [500, 1000, 1500] },
    { id: "assists", noun: "assists", total: ["A", "AST", "ASSISTS"], perGame: ["A/S", "APS"], marks: [1000, 2000, 3000] },
    { id: "aces", noun: "aces", total: ["SA", "ACE", "ACES"], marks: [100, 200] },
  ],
};
RULES.softball = RULES.baseball;

/** The stats a sport's storylines use, in order. */
export const rulesFor = (sport: string): readonly Rule[] => RULES[sport] ?? [];

/** Games-played labels. In hockey, soccer, lacrosse and water polo G is goals. */
const GAMES = (sport: string) => (["ice_hockey", "soccer", "lacrosse", "water_polo"].includes(sport) ? ["GP"] : ["GP", "G", "GAMES"]);

/** "1,140" or "19.0" as a number; null for "45.2%", "3-4", "1:30". */
function value(text: string): number | null {
  if (!/^-?[\d,]*\.?\d+$/.test(text)) return null;
  const n = Number(text.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/**
 * A line's cells as printed, games played included (the tile's parser,
 * statCells, leaves that out): "PPG 19.0" or "19.0 PPG".
 */
export function cellsOf(line: string): { label: string; value: string }[] {
  const body = line.replace(/^[A-Za-z][A-Za-z /&-]{0,30}:\s*/, "");
  return statItems(body).flatMap((raw) => {
    const item = raw.trim();
    const labelFirst = item.match(/^((?=[^\s]*[A-Za-z%])[A-Za-z0-9%][A-Za-z0-9%/+.-]*)\s+(-?[\d.,:%/-]+[A-Za-z%]*)$/);
    const valueFirst = item.match(/^(-?[\d.,:%/-]+)\s+([A-Za-z%][A-Za-z0-9%/+ .-]*)$/);
    if (labelFirst) return [{ label: labelFirst[1], value: labelFirst[2] }];
    if (valueFirst) return [{ label: valueFirst[2], value: valueFirst[1] }];
    return [];
  });
}

/** The first value of one of these labels in the lines, as it's printed (only lines from the rule's table, when it has one). */
function printed(lines: readonly string[], labels: readonly string[], table?: RegExp): string | null {
  // The whole season's line before "Conference Games Only", and each AVG by the column it averages: a college
  // sheet prints one after minutes, one after rebounds and one after points (Jed, Dec 29: 25.8 minutes read as points).
  for (const { table: name, cells } of readSeason(lines)) {
    if (table && !table.test(name ?? "")) continue;
    for (const label of labels) {
      const text = cells.get(label) ?? "";
      if (value(text) !== null) return text;
    }
  }
  return null;
}

const find = (lines: readonly string[], labels: readonly string[], table?: RegExp): number | null => value(printed(lines, labels, table) ?? "");

/** A player's figure in a rule: the per-game average when the stat is averaged, else the total. */
function figure(lines: readonly string[], rule: Rule, sport: string): { total: number | null; perGame: number | null } {
  let total = find(lines, rule.total, rule.table);
  let perGame = rule.perGame ? find(lines, rule.perGame, rule.table) : null;
  // Nobody has 19.4 points in total: a sheet that prints averages under "PTS", where 20.0 is one too.
  if (sport === "basketball" && total !== null && /\.\d/.test(printed(lines, rule.total, rule.table) ?? "")) {
    perGame ??= total;
    total = null;
  }
  if (perGame === null && total !== null) {
    const games = find(lines, GAMES(sport));
    if (games) perGame = total / games;
  }
  // The sheet's average and its total have to agree, or neither is said.
  if (sport === "basketball" && perGame !== null && total !== null) {
    const games = find(lines, GAMES(sport));
    if (games && total > perGame && Math.abs(total / games - perGame) > 0.15) return { total: null, perGame: null };
  }
  return { total, perGame };
}

// -----------------------------------------------------------------------------
// Who it's about
// -----------------------------------------------------------------------------

/** "Falcons", or the school for a team with no mascot. */
const nameOf = (team: StoryTeam) => team.mascot || team.school;
/** "the Falcons", or "Kettle Creek". */
const theTeam = (team: StoryTeam) => (team.mascot ? `the ${team.mascot}` : team.school);
/** "Falcons have", "Kettle Creek has". */
const has = (team: StoryTeam) => `${nameOf(team)} ${team.mascot ? "have" : "has"}`;
/** "Falcons'", "Storm's", "Kettle Creek's". */
const whose = (team: StoryTeam) => possessive(nameOf(team));

const playerAbout = (team: StoryTeam, player: StoryPlayer) => `${[player.first, player.last].filter(Boolean).join(" ")}, ${nameOf(team)}`;

type Made = Omit<Storyline, "kind"> & { kind: Exclude<Storyline["kind"], "yours"> };

function forPlayer(team: StoryTeam, player: StoryPlayer, made: Pick<Made, "key" | "kind" | "headline" | "support" | "source">): Made {
  return { ...made, side: team.side, playerId: player.id, who: player.who, about: playerAbout(team, player) };
}

function forTeam(team: StoryTeam, made: Pick<Made, "key" | "kind" | "headline" | "support" | "source">): Made {
  return { ...made, side: team.side, playerId: null, who: null, about: nameOf(team) };
}

// -----------------------------------------------------------------------------
// Players
// -----------------------------------------------------------------------------

/** TUNING: leaders worth a storyline per team, the first rules that have one, one per player. */
export const MAX_LEADERS = 3;

function leaders(team: StoryTeam, sport: string, timeZone?: string | null): Made[] {
  const out: Made[] = [];
  for (const rule of rulesFor(sport)) {
    if (out.length >= MAX_LEADERS) break;
    const ranked = team.players
      .map((player) => {
        const { total, perGame } = figure(player.season, rule, sport);
        return { player, by: rule.perGame ? (perGame ?? null) : total, total, perGame };
      })
      .filter((row): row is typeof row & { by: number } => row.by !== null && row.by > 0)
      .sort((a, b) => b.by - a.by);
    const [top, next] = ranked;
    // A lead needs someone to lead, and a tie isn't one. One lead per player: the rest go to the next stat's leader.
    if (!top || !next || top.by === next.by) continue;
    if (out.some((made) => made.who === top.player.who)) continue;
    const shown = (n: number) => (rule.perGame ? num(n, 1) : num(n));
    const headline = fit(
      rule.perGame
        ? `${top.player.last} leads ${theTeam(team)} at ${shown(top.by)} ${rule.noun}`
        : `${top.player.last} leads ${theTeam(team)} with ${shown(top.by)} ${rule.noun}`,
      `${top.player.last} leads ${theTeam(team)} in ${rule.noun}`,
      `${top.player.last} leads the team in ${rule.noun}`,
    );
    if (!headline) continue;
    out.push(
      forPlayer(team, top.player, {
        key: `leader:${team.side}:${top.player.who}:${rule.id}`,
        kind: "leader",
        headline,
        support: support(`${rule.perGame ? `${shown(top.by)} a game. ` : ""}Next best: ${next.player.last}, ${shown(next.by)}`),
        source: source(nameOf(team), "stats", team.statsAt, timeZone),
      }),
    );
  }
  return out;
}

/** TUNING: a milestone is in reach when it's at most this many games' average away. */
export const MILESTONE_REACH_GAMES = 1.5;

/** The next round number within reach of a career total, or null. */
export function milestoneFor(total: number, marks: readonly number[], reach: number): { mark: number; gap: number } | null {
  const mark = marks.find((m) => m > total);
  return mark !== undefined && mark - total <= reach ? { mark, gap: mark - total } : null;
}

function milestones(team: StoryTeam, sport: string, timeZone?: string | null): Made[] {
  const out: Made[] = [];
  for (const player of team.players) {
    if (player.career.length === 0) continue;
    for (const rule of rulesFor(sport)) {
      if (!rule.marks) continue;
      const total = find(player.career, rule.total, rule.table);
      if (total === null || total <= 0) continue;
      // The pace: this season's average, else the career's.
      const season = figure(player.season, rule, sport).perGame;
      const careerGames = find(player.career, GAMES(sport));
      const pace = season ?? (careerGames ? total / careerGames : null);
      if (!pace || pace <= 0) continue;
      const near = milestoneFor(total, rule.marks, pace * MILESTONE_REACH_GAMES);
      if (!near) continue;
      const headline = fit(
        `${player.last} is ${num(near.gap)} ${rule.noun} from ${num(near.mark)}`,
        `${player.last} ${num(near.gap)} from ${num(near.mark)} ${rule.noun}`,
        `${player.last} nears ${num(near.mark)} career ${rule.noun}`,
      );
      if (!headline) continue;
      out.push(
        forPlayer(team, player, {
          key: `milestone:${team.side}:${player.who}:${rule.id}:${near.mark}`,
          kind: "milestone",
          headline,
          support: support(`${num(total)} career ${rule.noun}, ${season !== null ? `averaging ${num(season, 1)} this season` : `${num(pace, 1)} a game`}`),
          source: source(nameOf(team), "career stats", team.statsAt, timeZone),
        }),
      );
    }
  }
  return out;
}

/** TUNING: a player's single-game high counts after this many games; the first rules this many are told. */
export const MIN_GAMES_FOR_PLAYER_HIGH = 3;
export const MAX_PLAYER_HIGHS = 2;

/** The team's best single game in each lead stat, from game-by-game lines. */
function playerHighs(team: StoryTeam, sport: string, timeZone?: string | null): Made[] {
  const out: Made[] = [];
  for (const rule of rulesFor(sport).slice(0, MAX_PLAYER_HIGHS)) {
    const best = team.players
      .filter((player) => player.games.length >= MIN_GAMES_FOR_PLAYER_HIGH)
      // Only lines from the rule's table, when it has one: a passing YDS is no rushing high.
      .flatMap((player) => player.games.map((game) => ({ player, game, n: find([game.line], rule.total, rule.table) })))
      .filter((row): row is typeof row & { n: number } => row.n !== null && row.n > 0)
      .sort((a, b) => b.n - a.n);
    const [top, next] = best;
    if (!top || (next && next.n === top.n && next.player !== top.player)) continue;
    const against = top.game.opponent ? ` vs. ${top.game.opponent}` : "";
    // The stat before the opponent: "141 vs. Stonegate" alone doesn't say 141 what. A dropped opponent goes in the support line.
    const headline = fit(
      `${possessive(top.player.last)} season high: ${num(top.n)} ${rule.noun}${against}`,
      `${possessive(top.player.last)} season high: ${num(top.n)} ${rule.noun}`,
      `${possessive(top.player.last)} high: ${num(top.n)} ${rule.noun}`,
    );
    if (!headline) continue;
    const when = [day(top.game.date), against && !headline.endsWith(against) ? against.trim() : ""].filter(Boolean).join(" ");
    // The rest of that game's line, as the upload printed it.
    const rest = cellsOf(top.game.line)
      .filter((cell) => !rule.total.includes(cell.label.toUpperCase()))
      .slice(0, 3)
      .map((cell) => `${cell.label} ${cell.value}`)
      .join(", ");
    out.push(
      forPlayer(team, top.player, {
        key: `high:${team.side}:${top.player.who}:${rule.id}`,
        kind: "high",
        headline,
        support: support([when, rest ? `with ${rest}` : ""].filter(Boolean).join(", ") || "This season's best in the team"),
        source: source(nameOf(team), "game stats", team.statsAt, timeZone),
      }),
    );
  }
  return out;
}

// -----------------------------------------------------------------------------
// Schedules
// -----------------------------------------------------------------------------

/** TUNING: a streak worth saying; games before form or a high means anything; how far form must move. */
export const MIN_STREAK = 3;
export const MIN_GAMES_FOR_FORM = 5;
export const FORM_CHANGE = 0.15;
export const MIN_GAMES_FOR_HIGH = 4;

type Played = ScheduleSource & { team_score: number; opponent_score: number };

/** Games with a score, before the game's date, oldest first. */
export function playedBefore(schedule: readonly ScheduleSource[], date: string): Played[] {
  return schedule
    .filter((game): game is Played => game.team_score !== null && game.opponent_score !== null && game.game_date < date)
    .sort((a, b) => a.game_date.localeCompare(b.game_date));
}

const result = (game: Played) => (game.team_score > game.opponent_score ? "W" : game.team_score < game.opponent_score ? "L" : "T");
const where = (game: ScheduleSource) => (game.site === "A" ? "at" : "vs.");
/** "Nov 20 vs. Briar Point, 64-66". */
const gameLine = (game: Played) => `${day(game.game_date)} ${where(game)} ${game.opponent}, ${game.team_score}-${game.opponent_score}`;

function streak(team: StoryTeam, played: readonly Played[], timeZone?: string | null): Made | null {
  const last = played.at(-1);
  const kind = last ? result(last) : "T";
  if (!last || kind === "T") return null;
  let length = 0;
  while (length < played.length && result(played[played.length - 1 - length]) === kind) length++;
  if (length < MIN_STREAK) return null;
  const first = played[played.length - length];
  const before = played[played.length - length - 1];
  const headline = fit(
    `${has(team)} ${kind === "W" ? "won" : "lost"} ${countWord(length)} straight`,
    `${nameOf(team)}: ${countWord(length)} ${kind === "W" ? "wins" : "losses"} in a row`,
  );
  if (!headline) return null;
  return forTeam(team, {
    // Its first game: the same streak as it grows.
    key: `streak:${team.side}:${kind}:${first.game_date}`,
    kind: "streak",
    headline,
    support: support(before ? `Last ${kind === "W" ? "loss" : "win"}: ${gameLine(before)}` : "Every game this season"),
    source: source(nameOf(team), "schedule", team.scheduleAt, timeZone),
  });
}

function form(team: StoryTeam, played: readonly Played[], timeZone?: string | null): Made | null {
  if (played.length < MIN_GAMES_FOR_FORM) return null;
  const average = (games: readonly Played[]) => games.reduce((sum, game) => sum + game.team_score, 0) / games.length;
  const recent = played.slice(-3);
  const season = average(played);
  const lately = average(recent);
  if (season <= 0 || Math.abs(lately - season) / season < FORM_CHANGE) return null;
  const up = lately > season;
  const headline = fit(
    up ? `${nameOf(team)} averaging ${num(lately, 1)} over the last three` : `${nameOf(team)} held to ${num(lately, 1)} over the last three`,
    up ? `${nameOf(team)} scoring ${num(lately, 1)} a game lately` : `${nameOf(team)} held to ${num(lately, 1)} lately`,
  );
  if (!headline) return null;
  return forTeam(team, {
    key: `form:${team.side}:${up ? "up" : "down"}`,
    kind: "form",
    headline,
    support: support(`Last three: ${recent.map((game) => game.team_score).join(", ")}. Season average: ${num(season, 1)}`),
    source: source(nameOf(team), "schedule", team.scheduleAt, timeZone),
  });
}

function teamHigh(team: StoryTeam, played: readonly Played[], timeZone?: string | null): Made | null {
  if (played.length < MIN_GAMES_FOR_HIGH) return null;
  const best = played.reduce((top, game) => (game.team_score > top.team_score ? game : top));
  const average = played.reduce((sum, game) => sum + game.team_score, 0) / played.length;
  const headline = fit(`${whose(team)} season high: ${best.team_score} ${where(best)} ${best.opponent}`, `${whose(team)} season high: ${best.team_score}`);
  if (!headline) return null;
  return forTeam(team, {
    key: `high:${team.side}:${best.game_date}`,
    kind: "high",
    headline,
    support: support(`${gameLine(best)}. They average ${num(average, 1)}`),
    source: source(nameOf(team), "schedule", team.scheduleAt, timeZone),
  });
}

// -----------------------------------------------------------------------------
// The two teams together
// -----------------------------------------------------------------------------

const STOP = new Set(["the", "high", "school", "hs", "academy", "prep", "college", "of", "at"]);
const nameWords = (text: string) =>
  plain(text)
    .split(" ")
    .filter((word) => word && !STOP.has(word));

/** Does an opponent as printed name this team ("Kettle Creek", "Kettle Creek Comets", "Kettle Creek HS")? */
export function namesTeam(opponent: string, team: Pick<StoryTeam, "school" | "mascot">): boolean {
  const said = nameWords(opponent);
  const school = nameWords(team.school);
  if (!said.length || !school.length) return false;
  const mascot = team.mascot ? nameWords(team.mascot) : [];
  // Every word of the school, and nothing else but the mascot.
  return school.every((word) => said.includes(word)) && said.every((word) => school.includes(word) || mascot.includes(word));
}

/** Whether a line somebody wrote names this opponent: "Friday, 7 p.m. at Weston". */
export function mentions(line: string, opponent: string): boolean {
  const [said, name] = [nameWords(line), nameWords(opponent)];
  return name.length > 0 && name.every((word) => said.includes(word));
}

/** Two opponents as printed, the same team. */
const sameOpponent = (a: string, b: string) => {
  const x = nameWords(a);
  const y = nameWords(b);
  return x.length > 0 && x.length === y.length && x.every((word) => y.includes(word));
};

/** The game turned round: the other team's side of it. */
const turned = (game: ScheduleSource): ScheduleSource => ({
  ...game,
  team_score: game.opponent_score,
  opponent_score: game.team_score,
  site: game.site === "H" ? "A" : game.site === "A" ? "H" : "N",
});

/** Both sides' telling of one fact about the two. */
function both(
  input: StoryInput,
  key: string,
  kind: "meeting" | "shared",
  tell: (us: StoryTeam, them: StoryTeam) => StoryText | null,
  from: string,
): Made | null {
  const home = tell(input.home, input.away);
  const away = tell(input.away, input.home);
  if (!home || !away) return null;
  return { key, kind, side: "both", playerId: null, who: null, about: "Both teams", ...home, sides: { home, away }, source: from };
}

function meetings(input: StoryInput): Made | null {
  const { home, away, date } = input;
  // From the home schedule, else the away one turned round. This game isn't one.
  let games = home.schedule.filter((game) => namesTeam(game.opponent, away) && game.game_date !== date);
  let from = source(nameOf(home), "schedule", home.scheduleAt, input.timeZone);
  if (games.length === 0) {
    games = away.schedule.filter((game) => namesTeam(game.opponent, home) && game.game_date !== date).map(turned);
    from = source(nameOf(away), "schedule", away.scheduleAt, input.timeZone);
  }
  if (games.length === 0) return null;
  const earlier = playedBefore(games, date);
  const later = games.filter((game) => game.game_date > date).sort((a, b) => a.game_date.localeCompare(b.game_date));
  const next = later[0];
  const placeOf = (game: ScheduleSource) => (game.site === "H" ? home.school : game.site === "A" ? away.school : null);
  const again = next ? `Again ${day(next.game_date)}${placeOf(next) ? ` at ${placeOf(next)}` : ""}` : "";
  const total = earlier.length + 1 + later.length;

  const tell = (us: StoryTeam, them: StoryTeam): StoryText | null => {
    const mine = (game: Played) => (us === home ? game : (turned(game) as Played));
    if (earlier.length === 0) {
      if (!next) return null;
      const headline = fit(`First of ${countWord(total)} with ${theTeam(them)}`, `First of ${countWord(total)} meetings this season`);
      return headline ? { headline, support: again } : null;
    }
    const wins = earlier.filter((game) => result(mine(game)) === "W").length;
    const losses = earlier.filter((game) => result(mine(game)) === "L").length;
    const last = mine(earlier.at(-1)!);
    const lastLine = `${day(last.game_date)}: ${last.team_score}-${last.opponent_score}${again ? `. ${again}` : ""}`;
    if (earlier.length === 1) {
      const won = result(last) === "W";
      const score = `${Math.max(last.team_score, last.opponent_score)}-${Math.min(last.team_score, last.opponent_score)}`;
      const headline =
        result(last) === "T"
          ? fit(`First meeting with ${theTeam(them)} ended ${score}`, `First meeting ended in a ${score} tie`)
          : fit(`${nameOf(us)} ${won ? "won" : "lost"} the first meeting ${score}`, `${nameOf(us)} ${won ? "won" : "lost"} the first meeting`);
      return headline ? { headline, support: support(lastLine) } : null;
    }
    const headline =
      wins === losses
        ? fit(`${nameOf(us)} and ${nameOf(them)} split ${countWord(earlier.length)} meetings`, `Season series is tied`)
        : fit(
            `${has(us)} ${wins > losses ? "won" : "lost"} ${countWord(Math.max(wins, losses))} of ${countWord(earlier.length)} meetings`,
            `${nameOf(us)} ${wins > losses ? "lead" : "trail"} the season series`,
          );
    return headline ? { headline, support: support(`Most recently ${lastLine}`) } : null;
  };
  const key = `meeting:${games
    .map((game) => game.game_date)
    .sort()
    .join(",")}`;
  return both(input, key, "meeting", tell, from);
}

/** TUNING: shared opponents told, the ones the two teams did differently against first. */
export const MAX_SHARED = 2;

function shared(input: StoryInput): Made[] {
  const { home, away, date } = input;
  const homeGames = playedBefore(home.schedule, date).filter((game) => !namesTeam(game.opponent, away));
  const awayGames = playedBefore(away.schedule, date).filter((game) => !namesTeam(game.opponent, home));
  const pairs: { opponent: string; home: Played; away: Played }[] = [];
  for (const game of [...homeGames].reverse()) {
    if (pairs.some((pair) => sameOpponent(pair.opponent, game.opponent))) continue;
    const theirs = [...awayGames].reverse().find((other) => sameOpponent(other.opponent, game.opponent));
    if (theirs) pairs.push({ opponent: game.opponent, home: game, away: theirs });
  }
  const differ = (pair: (typeof pairs)[number]) => result(pair.home) !== result(pair.away);
  return pairs
    .sort((a, b) => Number(differ(b)) - Number(differ(a)))
    .slice(0, MAX_SHARED)
    .flatMap((pair) => {
      const did = (game: Played) => (result(game) === "W" ? "beat" : result(game) === "L" ? "lost to" : "tied");
      const by = (game: Played) => Math.abs(game.team_score - game.opponent_score);
      const tell = (us: StoryTeam, them: StoryTeam): StoryText | null => {
        const [ours, theirs] = us === home ? [pair.home, pair.away] : [pair.away, pair.home];
        const same = result(ours) === result(theirs);
        const headline = fit(
          same && result(ours) !== "T"
            ? `${nameOf(us)} ${did(ours)} ${pair.opponent} by ${by(ours)}; ${nameOf(them)} by ${by(theirs)}`
            : `${nameOf(us)} ${did(ours)} ${pair.opponent}; ${nameOf(them)} ${did(theirs)} them`,
          `${nameOf(us)} ${did(ours)} ${pair.opponent}; ${nameOf(them)} ${did(theirs)} them`,
          `Both teams played ${pair.opponent}`,
          `A shared opponent: ${pair.opponent}`,
        );
        return headline ? { headline, support: support(`${nameOf(us)} ${gameLine(ours)}. ${nameOf(them)} ${gameLine(theirs)}`) } : null;
      };
      const made = both(input, `shared:${nameWords(pair.opponent).join("-")}`, "shared", tell, `${nameOf(home)} and ${nameOf(away)} schedules`);
      return made ? [made] : [];
    });
}

// -----------------------------------------------------------------------------
// The team's own
// -----------------------------------------------------------------------------

/** The team's own storylines, split to a headline, each about the one player it names, if it names one. */
function uploaded(team: StoryTeam, timeZone?: string | null): Made[] {
  return team.storylines.flatMap((text) => {
    const { headline, support: rest } = splitStoryline(text);
    if (!headline) return [];
    const words = new Set(plain(text).split(" "));
    const named = team.players.filter((player) => {
      const last = plain(player.last);
      return last.length > 1 && (last.includes(" ") ? plain(text).includes(last) : words.has(last));
    });
    const made = {
      key: `uploaded:${team.side}:${hash(plain(text))}`,
      kind: "uploaded" as const,
      headline,
      support: rest,
      source: source(nameOf(team), "storylines", team.storylinesAt, timeZone).replace(", uploaded ", ", "),
    };
    return [named.length === 1 ? forPlayer(team, named[0], made) : forTeam(team, made)];
  });
}

// -----------------------------------------------------------------------------
// All of them
// -----------------------------------------------------------------------------

/** What one team's uploads give on their own, whoever they play. `date`: the games before it have been played. */
function ownRows(team: StoryTeam, sport: string, date: string, timeZone?: string | null): Made[] {
  const played = playedBefore(team.schedule, date);
  return [
    ...milestones(team, sport, timeZone),
    ...leaders(team, sport, timeZone),
    ...uploaded(team, timeZone),
    ...playerHighs(team, sport, timeZone),
    ...[streak(team, played, timeZone), form(team, played, timeZone), teamHigh(team, played, timeZone)].filter((made) => made !== null),
  ];
}

/**
 * In the list's own order (Jed's answer: milestones, streaks, the team's own,
 * leaders, meetings and shared opponents, form, highs), home before away
 * within each kind.
 */
function inTurn(rows: readonly Made[]): Storyline[] {
  const rank = (row: Made) => STORY_KINDS.indexOf(row.kind) * 2 + (row.side === "away" ? 1 : 0);
  // One row per key: the same fact found twice is told once.
  const seen = new Set<string>();
  return rows
    .map((row, i) => ({ row, i }))
    .sort((a, b) => rank(a.row) - rank(b.row) || a.i - b.i)
    .map(({ row }) => row)
    .filter((row) => !seen.has(row.key) && Boolean(seen.add(row.key)));
}

/** Every storyline for the game. */
export function computeStorylines(input: StoryInput): Storyline[] {
  const { sport, home, away, date, timeZone } = input;
  const meeting = meetings(input);
  return inTurn([...[home, away].flatMap((team) => ownRows(team, sport, date, timeZone)), ...(meeting ? [meeting] : []), ...shared(input)]);
}

/** Later than any game: with nothing scheduled, every game with a score has been played. */
const NO_GAME = "9999-12-31";

/**
 * A team's storylines on its own page, with no game scheduled (Jed, Dec 30):
 * the ones its stats and schedule give, as Create Game will offer them. Its
 * own typed lines aren't repeated: they're right above, to edit.
 */
export function teamStorylines(team: StoryTeam, sport: string): Storyline[] {
  return inTurn(ownRows(team, sport, NO_GAME)).filter((row) => row.kind !== "uploaded");
}
