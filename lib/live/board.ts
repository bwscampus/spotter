import { contrast } from "@/lib/design/tokens";
import { isScoringStat } from "./scoringWords";
import { readableColor } from "@/lib/teams";
import { cleanCards, cleanExtra, type PlayerExtra, type TeamCard } from "@/lib/yourBoard/contents";

// =============================================================================
// The live screen's data (Phase 5, Jed, Dec 3): both teams as the board draws
// them, built once on the server from what's saved (the team, its players and
// schedule) so the browser only copies strings. Pure, so it's tested without a
// database or a browser.
// =============================================================================

/**
 * One stat. `scoring` marks the ones a scoring word puts first
 * (lib/live/scoringWords.ts); `extra` is a scoring stat past the usual six,
 * shown only when a scoring word opened the tile.
 */
export type LiveStat = { label: string; value: string; scoring?: boolean; extra?: boolean };

export interface LivePlayer {
  /** The roster_players id: the key a tile opens by (a click now, the voice step later). */
  id: string;
  /** "24", or "–" when the roster gave none. */
  jersey: string;
  first: string;
  last: string;
  position: string;
  grade: string;
  height: string;
  weight: string;
  /** How to say a hard name, as typed on the team page. */
  respelling: string | null;
  starter: boolean;
  facts: string[];
  /** The numbers a resting tile leads with: the first stat line's first four. */
  lead: LiveStat[];
  /** The next ones an open tile adds. */
  more: LiveStat[];
  /** Who they are across roster saves (public.roster_player_identity): a saved order names them by it. */
  who?: string;
  /** Their stat lines as the upload saved them, and their game-by-game lines before this game: the prep board's numbers (lib/live/prep/stats.ts). */
  season?: string[];
  games?: { date: string; opponent: string; line: string }[];
  /** Their career lines, as saved. */
  career?: string[];
  /** Only when an upload had them (0062; Jed, Dec 26). */
  hometown?: string | null;
  bats?: string | null;
  throws?: string | null;
  /** Their tag, notes and other stat lines from an uploaded board. */
  extra?: PlayerExtra | null;
}

export type GameResult = {
  date: string;
  opponent: string;
  site: "vs" | "at" | "vs*";
  result: string | null;
  league: boolean;
  today: boolean;
  /** "2026-12-11": for the day of the week. */
  iso?: string;
  /** Where it falls against the game being called. A game with no score isn't one still to come just because nobody typed the score. */
  when?: "past" | "today" | "next";
};

export interface LiveTeam {
  side: "home" | "away";
  id: string;
  school: string;
  mascot: string;
  color: string;
  /** White or ink, whichever reads better on the team color. */
  onColor: string;
  /** The team color, darkened if needed to read as text on the page. */
  textColor: string;
  /** A pale tint of the team color, for open tiles. Ink reads on it. */
  tint: string;
  /** "5-1", or null with no scores in the schedule. */
  record: string | null;
  /** "W3", or null. */
  streak: string | null;
  /** The team's own numbers on the line under its bar (League, PPG, Allowed ...). */
  numbers: LiveStat[];
  coach: string | null;
  storylines: string[];
  results: GameResult[];
  players: LivePlayer[];
  /** Who leads the team in what, when it isn't worked out from the players: a blank board's. */
  leaders?: [string, string][];
  /** The headed boxes of an uploaded board: the coach, team stats, score by quarter (0062). */
  cards?: TeamCard[];
}

// -----------------------------------------------------------------------------
// Colors
// -----------------------------------------------------------------------------

/** A team with no color saved: a quiet slate, so the board still reads (DECISIONS, Dec 3). */
export const NO_TEAM_COLOR = "#4a5563";

function mix(hex: string, amount: number): string {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `#${c
    .map((v) =>
      Math.round(v + (255 - v) * amount)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** White or ink for text on the color (whichever reads better), the color made readable as text, and its pale tint. */
export function teamColors(color: string): { onColor: string; textColor: string; tint: string } {
  return {
    onColor: contrast("#ffffff", color) >= contrast("#0e1116", color) ? "#ffffff" : "#0e1116",
    textColor: readableColor(color) ?? color,
    tint: mix(color, 0.9),
  };
}

// -----------------------------------------------------------------------------
// Names and order
// -----------------------------------------------------------------------------

/** Jersey order the way a board reads it: 00 before 0, then 1, 2, ...; a jersey that isn't a number goes last. */
export function byNumber(a: { jersey: string }, b: { jersey: string }): number {
  const rank = (j: string) => (j === "00" ? -1 : /^\d+$/.test(j) ? Number(j) : Infinity);
  const ra = rank(a.jersey);
  const rb = rank(b.jersey);
  return ra === rb ? a.jersey.localeCompare(b.jersey) : ra < rb ? -1 : 1;
}

/** Rough width of a name in caps, in ems of Albert Sans at weight 500. */
function capsWidth(name: string): number {
  let em = 0;
  for (const ch of name.toUpperCase()) em += "WM".includes(ch) ? 0.95 : "I'".includes(ch) ? 0.32 : " -".includes(ch) ? 0.35 : 0.68;
  return em * 1.04 + 0.3;
}

/** How much room a surname takes, in average letters: W and M are wider, so "Newman" needs more than "Vernon". */
export function nameRoom(last: string): number {
  const wide = (letter: RegExp) => last.match(letter)?.length ?? 0;
  return Math.max(5, last.length + 0.4 * wide(/w/gi) + 0.1 * wide(/m/gi));
}

/** How large a last name can be in its box (CSS container units), from its letters: big names, never under 18px (16px where Jed allowed it). */
export function nameSize(name: string, max: number, min = 18): string {
  return `clamp(${min}px, calc(100cqw / ${capsWidth(name).toFixed(2)}), ${max}px)`;
}

// -----------------------------------------------------------------------------
// Stats
// -----------------------------------------------------------------------------

const TABLE_SHORT: Record<string, string> = {
  passing: "Pass",
  rushing: "Rush",
  receiving: "Rec",
  defense: "Def",
  defensive: "Def",
  kicking: "Kick",
  punting: "Punt",
  returns: "Ret",
  scoring: "Scor",
  pitching: "Pitch",
  batting: "Bat",
  hitting: "Bat",
  fielding: "Fld",
  goalie: "Goal",
  goalkeeping: "Goal",
};

/** Games played: true, but not worth a tile's room. */
const SKIPPED = new Set(["GP", "G"]);
/** In hockey G is goals, the first scoring stat (Jed, Dec 3), so only games played is skipped. */
const SKIPPED_HOCKEY = new Set(["GP"]);

/** A stat line's items. The comma in "YDS 1,204" is part of the number. */
export const statItems = (body: string): string[] => body.split(/,(?!\d{3}(?!\d))\s*|\s+·\s+/);

/**
 * One saved stat line as cells: "Rushing: ATT 88, YDS 455, TD 9" (the way
 * uploads save them, lib/firstTeam.ts statLine) or "19.0 PPG". A named
 * table's cells carry its short name after the first line ("Rec YDS"), so two
 * YDS never read alike.
 */
export function statCells(line: string, prefix = false, sport?: string): LiveStat[] {
  const skipped = sport === "ice_hockey" ? SKIPPED_HOCKEY : SKIPPED;
  const named = line.match(/^([A-Za-z][A-Za-z /&-]{0,30}):\s*(.*)$/);
  const table = named ? named[1].trim() : null;
  const body = named ? named[2] : line;
  const short = table ? (TABLE_SHORT[table.toLowerCase()] ?? table.split(/\s+/)[0]) : null;
  const cells: LiveStat[] = [];
  for (const raw of statItems(body)) {
    const item = raw.trim();
    if (!item) continue;
    // "PPG 19.0" (label first) or "19.0 PPG" (value first).
    const labelFirst = item.match(/^((?=[^\s]*[A-Za-z%])[A-Za-z0-9%][A-Za-z0-9%/+.-]*)\s+(-?[\d.,:%/-]+[A-Za-z%]*)$/);
    const valueFirst = item.match(/^(-?[\d.,:%/-]+)\s+([A-Za-z%][A-Za-z0-9%/+ .-]*)$/);
    const [label, value] = labelFirst ? [labelFirst[1], labelFirst[2]] : valueFirst ? [valueFirst[2], valueFirst[1]] : [null, null];
    if (!label || !value) continue;
    if (skipped.has(label.toUpperCase())) continue;
    cells.push({ label: prefix && short ? `${short} ${label}` : label, value });
  }
  return cells;
}

/**
 * A player's lead numbers (the first line's first four) and the rest an open
 * tile adds (up to six). With a sport, scoring stats are marked, and any past
 * the six come along as extras for a tile a scoring word opens.
 */
export function playerStats(lines: readonly string[], sport?: string): { lead: LiveStat[]; more: LiveStat[] } {
  const mark = (s: LiveStat): LiveStat => (sport && isScoringStat(sport, s.label) ? { ...s, scoring: true } : s);
  const first = (lines[0] ? statCells(lines[0], false, sport) : []).map(mark);
  const rest = [...first.slice(4), ...lines.slice(1).flatMap((line) => statCells(line, true, sport))].map(mark);
  const extra = rest
    .slice(6)
    .filter((s) => s.scoring)
    .map((s) => ({ ...s, extra: true }));
  return { lead: first.slice(0, 4), more: [...rest.slice(0, 6), ...extra] };
}

/** The stat labels most of a team's players lead with, in their order: a number-rows board's column heads. */
export function leadColumns(players: readonly Pick<LivePlayer, "lead">[], count: number): string[] {
  const seen = new Map<string, { n: number; at: number }>();
  for (const p of players) {
    p.lead.forEach((s, i) => {
      const had = seen.get(s.label);
      seen.set(s.label, { n: (had?.n ?? 0) + 1, at: Math.min(had?.at ?? i, i) });
    });
  }
  return [...seen.entries()]
    .sort((a, b) => b[1].n - a[1].n || a[1].at - b[1].at)
    .slice(0, count)
    .sort((a, b) => a[1].at - b[1].at)
    .map(([label]) => label);
}

// -----------------------------------------------------------------------------
// Building a team
// -----------------------------------------------------------------------------

export type PlayerSource = {
  id: string;
  jersey: string | null;
  first_name: string | null;
  last_name: string;
  position: string | null;
  grade: string | null;
  height: string | null;
  weight: string | null;
  pronunciations: string[];
  starter: boolean;
  facts: string[];
  season_lines: string[];
  who?: string;
  game_lines?: { date: string; opponent: string; line: string }[];
  career_lines?: string[] | null;
  hometown?: string | null;
  bats?: string | null;
  throws?: string | null;
  extra?: unknown;
};

export type TeamSource = {
  id: string;
  school: string;
  mascot: string | null;
  color: string | null;
  coach: string | null;
  storylines: string[];
  cards?: unknown;
};

export type ScheduleSource = {
  game_date: string;
  opponent: string;
  site: "H" | "A" | "N";
  team_score: number | null;
  opponent_score: number | null;
  is_league: boolean;
};

/** What the line under a team's bar calls its points, by sport. Volleyball's scores are sets, so it shows none. */
const SCORING: Record<string, { for: string; against: string } | null> = {
  basketball: { for: "PPG", against: "Allowed" },
  football: { for: "PPG", against: "Allowed" },
  baseball: { for: "Runs", against: "Allowed" },
  softball: { for: "Runs", against: "Allowed" },
  ice_hockey: { for: "GF", against: "GA" },
  soccer: { for: "GF", against: "GA" },
  lacrosse: { for: "GF", against: "GA" },
  water_polo: { for: "GF", against: "GA" },
  volleyball: null,
};

const RESPELLING_MAX = 24;
const per = (n: number, games: number) => (games ? (n / games).toFixed(1) : "0.0");
const shortDate = (iso: string) => {
  const [, m, d] = iso.split("-").map(Number);
  return `${m}/${d}`;
};

function livePlayer(p: PlayerSource, sport: string, today: string | null): LivePlayer {
  const say = p.pronunciations[0]?.trim() || null;
  return {
    id: p.id,
    jersey: p.jersey?.trim() || "–",
    first: p.first_name?.trim() ?? "",
    last: p.last_name,
    position: p.position ?? "",
    grade: p.grade ?? "",
    height: p.height ?? "",
    weight: p.weight ?? "",
    respelling: say && say.length <= RESPELLING_MAX ? say : null,
    starter: p.starter,
    facts: p.facts,
    ...playerStats(p.season_lines, sport),
    who: p.who,
    season: p.season_lines,
    // A line from this game or later isn't recent form.
    games: (Array.isArray(p.game_lines) ? p.game_lines : []).filter((g) => !today || !g.date || g.date < today),
    career: p.career_lines ?? [],
    hometown: p.hometown?.trim() || null,
    bats: p.bats?.trim() || null,
    throws: p.throws?.trim() || null,
    extra: cleanExtra(p.extra),
  };
}

/** A team as the live board draws it. `today` is the game's date ("2026-12-11"), marked in its schedule. */
export function liveTeam(
  side: "home" | "away",
  team: TeamSource,
  players: readonly PlayerSource[],
  schedule: readonly ScheduleSource[],
  sport: string,
  today: string | null,
): LiveTeam {
  const color = team.color && /^#[0-9a-f]{6}$/i.test(team.color) ? team.color : NO_TEAM_COLOR;
  const games = [...schedule].sort((a, b) => a.game_date.localeCompare(b.game_date));
  const played = games.filter((g) => g.team_score !== null && g.opponent_score !== null);
  const won = (g: ScheduleSource) => g.team_score! > g.opponent_score!;
  const lost = (g: ScheduleSource) => g.team_score! < g.opponent_score!;
  const tally = (list: ScheduleSource[]) => {
    const w = list.filter(won).length;
    const l = list.filter(lost).length;
    const t = list.length - w - l;
    return `${w}-${l}${t ? `-${t}` : ""}`;
  };
  let streak: string | null = null;
  const last = played[played.length - 1];
  if (last && (won(last) || lost(last))) {
    let n = 0;
    for (let i = played.length - 1; i >= 0 && won(played[i]) === won(last) && (won(played[i]) || lost(played[i])); i--) n++;
    streak = `${won(last) ? "W" : "L"}${n}`;
  }
  const league = played.filter((g) => g.is_league);
  const lastPlayed = played.at(-1)?.game_date ?? "";
  const when = (date: string): GameResult["when"] => (date === today ? "today" : (today ? date < today : date <= lastPlayed) ? "past" : "next");
  const scoring = SCORING[sport];
  const numbers: LiveStat[] = [];
  if (league.length) numbers.push({ label: "League", value: tally(league) });
  if (scoring && played.length) {
    numbers.push({
      label: scoring.for,
      value: per(
        played.reduce((n, g) => n + g.team_score!, 0),
        played.length,
      ),
    });
    numbers.push({
      label: scoring.against,
      value: per(
        played.reduce((n, g) => n + g.opponent_score!, 0),
        played.length,
      ),
    });
  }
  return {
    side,
    id: team.id,
    school: team.school,
    mascot: team.mascot ?? "",
    color,
    ...teamColors(color),
    record: played.length ? tally(played) : null,
    streak,
    numbers,
    coach: team.coach,
    storylines: team.storylines,
    results: games.map((g) => ({
      date: shortDate(g.game_date),
      opponent: g.opponent,
      site: g.site === "H" ? "vs" : g.site === "A" ? "at" : "vs*",
      result: g.team_score === null || g.opponent_score === null ? null : `${won(g) ? "W" : lost(g) ? "L" : "T"} ${g.team_score}-${g.opponent_score}`,
      league: g.is_league,
      today: g.game_date === today,
      iso: g.game_date,
      when: when(g.game_date),
    })),
    players: players.map((p) => livePlayer(p, sport, today)),
    cards: cleanCards(team.cards),
  };
}

/** "Ashford Glen Falcons". */
export const fullName = (team: Pick<LiveTeam, "school" | "mascot">) => [team.school, team.mascot].filter(Boolean).join(" ");

/**
 * How the top bar names a team, longest first: "Ashford Glen Falcons", then
 * "Ashford Glen", then "AG Falcons" (Jed, Dec 30: a name may be shortened, never
 * cut off). Each is there once.
 */
export function teamNames(team: Pick<LiveTeam, "school" | "mascot">): string[] {
  const letters = (team.school ?? "")
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase());
  const initials = letters.length > 1 ? letters.join("") : team.school;
  return [...new Set([fullName(team), team.school || team.mascot, [initials, team.mascot].filter(Boolean).join(" ")])].filter((name): name is string =>
    Boolean(name),
  );
}
