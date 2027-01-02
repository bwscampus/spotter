import { byNumber, leadColumns, type GameResult, type LivePlayer, type LiveTeam } from "@/lib/live/board";
import { namesTeam } from "@/lib/storylines/compute";
import { leaders, TIED_NAMES } from "./stats";

// =============================================================================
// Team facts beside and under the players (Jed, Dec 22 and 30): leaders and team
// stats down each side, the last five and next two along the bottom, the coach
// under the team's name, and the matchup on paper. Always the same blocks in the
// same places, both teams alike: with something missing a block says so in words
// and keeps its size, so no two boards are laid out differently. Every number is
// from the schedules and the players' stats; one we don't have is never a 0 or a dash.
// =============================================================================

export type Info = {
  key: string;
  title: string;
  rows: [string, string][];
  /** The team's own boxes (ownBoxes.ts) also have words and tables. */
  lines?: string[];
  table?: { cols: string[]; rows: string[][] } | null;
};
export type MatchupRow = { label: string; away: string; home: string };

/** Before the game being called. An older game with no word on when it was goes by its score. */
const isPast = (g: GameResult) => (g.when ? g.when === "past" : !g.today && g.result !== null);
export const played = (team: LiveTeam) => team.results.filter((g) => isPast(g) && g.result);
export const tally = (results: readonly string[]) => {
  const n = (letter: string) => results.filter((r) => r.startsWith(letter)).length;
  return `${n("W")}-${n("L")}${n("T") ? `-${n("T")}` : ""}`;
};
/** The team's earlier games against this opponent. */
const meetings = (team: LiveTeam, them: LiveTeam) => played(team).filter((g) => namesTeam(g.opponent, them));

export function matchup(away: LiveTeam, home: LiveTeam): MatchupRow[] {
  const rows: MatchupRow[] = [];
  const add = (label: string, a: string | null | undefined, h: string | null | undefined) => {
    // One side known is still worth reading; its other cell stays empty.
    if (a || h) rows.push({ label, away: a ?? "", home: h ?? "" });
  };
  add("Record", away.record, home.record);
  const number = (team: LiveTeam, label: string) => team.numbers.find((n) => n.label === label)?.value;
  for (const label of new Set([...away.numbers, ...home.numbers].map((n) => n.label))) add(label, number(away, label), number(home, label));
  add("Streak", away.streak, home.streak);
  const last = (team: LiveTeam) => {
    const five = played(team).slice(-5);
    return five.length === 5 ? tally(five.map((g) => g.result!)) : null;
  };
  add("Last 5", last(away), last(home));
  // From either schedule: the other side of it is the same games.
  const [a, h] = [meetings(away, home), meetings(home, away)];
  const flip = (results: string[]) => results.map((r) => (r.startsWith("W") ? "L" : r.startsWith("L") ? "W" : r));
  const [as, hs] = [a.map((g) => g.result!), h.map((g) => g.result!)];
  if (as.length || hs.length) add("Head to head", tally(as.length >= hs.length ? as : flip(hs)), tally(hs.length > as.length ? hs : flip(as)));
  return rows;
}

// -----------------------------------------------------------------------------
// The last five and the next two
// -----------------------------------------------------------------------------

export const LAST = 5;
export const NEXT = 2;

/**
 * The last five games, newest first. Ones with a score come first; when fewer
 * than five have one, earlier games on the schedule that nobody scored fill in
 * (their `result` is null), so a team has five whenever it has played five.
 */
export function lastFive(team: LiveTeam): GameResult[] {
  const past = team.results.map((game, i) => ({ game, i })).filter(({ game }) => isPast(game));
  const scored = past.filter(({ game }) => game.result).slice(-LAST);
  const rest = scored.length < LAST ? past.filter(({ game }) => !game.result).slice(scored.length - LAST) : [];
  return [...scored, ...rest].sort((a, b) => b.i - a.i).map(({ game }) => game);
}

/** The games after the one being called, soonest first. */
export function comingUp(team: LiveTeam): GameResult[] {
  if (team.results.some((g) => g.when)) return team.results.filter((g) => g.when === "next");
  const today = team.results.findIndex((g) => g.today);
  const from = today >= 0 ? today + 1 : team.results.findLastIndex((g) => g.result) + 1;
  return team.results.slice(from).filter((g) => !g.result);
}
export const nextTwo = (team: LiveTeam): GameResult[] => comingUp(team).slice(0, NEXT);

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** "Fri 12/11". */
export const dayOf = (game: GameResult): string => {
  const at = game.iso ? new Date(`${game.iso}T00:00:00Z`) : null;
  return [at && !Number.isNaN(at.getTime()) ? DAYS[at.getUTCDay()] : null, game.date].filter(Boolean).join(" ");
};
/** "at Weston", "vs Weston", and "vs Weston, neutral site". */
export const against = (game: GameResult): string => `${game.site === "at" ? "at" : "vs"} ${game.opponent}`;

// -----------------------------------------------------------------------------
// Down each side
// -----------------------------------------------------------------------------

/** One block, with the same labels for both teams. `value` is null where this team doesn't have it. */
export type Fact = { label: string; value: string | null };

const LONG_LEADERS: Record<string, string> = { Rush: "Rushing", Rec: "Receiving", Tkl: "Tackles" };

/** A sport with no leaders of its own (soccer): the best at each number its players lead with. */
function bestAt(players: readonly LivePlayer[]): [string, string][] {
  return leadColumns([...players].sort(byNumber), 3).flatMap((label) => {
    const all = players.flatMap((player) => {
      const value = player.lead.find((stat) => stat.label === label)?.value;
      const n = Number(value?.replace(/,/g, ""));
      return value && n ? [{ last: player.last, value, n }] : [];
    });
    const most = Math.max(...all.map((row) => row.n));
    const best = all.filter((row) => row.n === most);
    if (!best.length) return [];
    const named = best.map((row) => row.last).join(", ");
    return [
      [label, `${best.length > 2 || (best.length > 1 && named.length > TIED_NAMES) ? `${best.length} tied at` : named} ${best[0].value}`] as [string, string],
    ];
  });
}

const leadersOf = (team: LiveTeam, sport: string): [string, string][] => {
  const own = team.leaders ?? leaders(team.players, sport);
  return own.length ? own : bestAt(team.players);
};

/** Wins and losses at home or on the road. */
const at = (team: LiveTeam, site: GameResult["site"]) => {
  const games = played(team).filter((g) => g.site === site);
  return games.length ? tally(games.map((g) => g.result!)) : null;
};

/** How many numbers a team shows on its side. */
const STATS = 4;

/** What both sides show: the same leaders and the same four team numbers, in the same order. */
export function sideFacts(away: LiveTeam, home: LiveTeam, sport: string): Record<"away" | "home", { leaders: Fact[]; stats: Fact[] }> {
  const both = [away, home];
  const lead = both.map((team) => leadersOf(team, sport));
  const names = [...new Set((lead[0].length >= lead[1].length ? lead : [...lead].reverse()).flat().map(([name]) => name))].slice(0, 5);
  // What the sport scores, then league, streak, home and road: the first four either team has.
  const numbers = both.map((team): [string, string | null][] => {
    const own = (label: string) => team.numbers.find((n) => n.label === label)?.value ?? null;
    const scoring = [...new Set(both.flatMap((t) => t.numbers.map((n) => n.label)))].filter((label) => label !== "League");
    return [
      ...scoring.map((label): [string, string | null] => [label, own(label)]),
      ["League", own("League")],
      ["Streak", team.streak],
      ["Home", at(team, "vs")],
      ["Road", at(team, "at")],
    ];
  });
  const shown = numbers[0].flatMap(([label, value], i) => (value || numbers[1][i][1] ? [label] : [])).slice(0, STATS);
  const facts = (labels: string[], rows: readonly (readonly [string, string | null])[]): Fact[] =>
    labels.map((label) => ({ label: LONG_LEADERS[label] ?? label, value: rows.find(([l]) => l === label)?.[1] ?? null }));
  return {
    away: { leaders: facts(names, lead[0]), stats: facts(shown, numbers[0]) },
    home: { leaders: facts(names, lead[1]), stats: facts(shown, numbers[1]) },
  };
}

// -----------------------------------------------------------------------------
// The head coach, under the team's name
// -----------------------------------------------------------------------------

/** `more`: what else is known, a title or a storyline, whole: their card shows it once their name is said. */
export type Coach = { name: string; record: string | null; years: string | null; more: string[] };

/** TUNING: the longest fact on the coach's card, about two lines on a small laptop, and the most facts. */
const COACH_FACT = 120;
const COACH_FACTS = 4;
const RECORD = /^(?:(?:career|overall|school)\s+)?(?:record:?\s*)?(\d{1,4}-\d{1,4}(?:-\d{1,4})?)(?:\s+(?:career|overall|record|here|at school))?$/i;
const YEARS = /\b(?:years?|yrs?|seasons?)\b|\bsince\s+\d{4}\b/i;
const plainWords = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** What the team's page and its files say about the head coach: "Dan Prewitt, 6th year, 44-21" and the lines on the coach's card. Null: nobody's named. */
export function coachOf(team: LiveTeam, rail: readonly { headline: string; playerId: string | null; side: "home" | "away" | "both" }[] = []): Coach | null {
  const cards = (team.cards ?? []).filter((card) => card.kind === "coach");
  const lines = [team.coach ?? "", ...cards.flatMap((card) => card.lines)].map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return null;
  const parts = (line: string) =>
    line
      .replace(/^(?:head\s+)?coach:?\s+/i, "")
      .split(/\s*[,;·|()]\s*/)
      .map((part) => part.trim())
      .filter(Boolean);
  const [first, ...rest] = parts(lines[0]);
  if (!first) return null;
  const coach: Coach = { name: first, record: null, years: null, more: [] };
  const seen = new Set([plainWords(first)]);
  const take = (part: string, whole: string = part) => {
    const record = part.match(RECORD)?.[1];
    if (record) coach.record ??= record;
    else if (YEARS.test(part) && part.length <= 24) coach.years ??= part;
    else if (!seen.has(plainWords(whole))) {
      seen.add(plainWords(whole));
      if (whole.length <= COACH_FACT && coach.more.length < COACH_FACTS) coach.more.push(whole);
    }
  };
  rest.forEach((part) => take(part));
  for (const line of lines.slice(1)) {
    const bits = parts(line);
    // "Dan Prewitt, 6th year, 44-21" again, or "6th year, 44-21": its parts. Any other line is a fact, kept whole.
    const facts = bits.filter((bit) => plainWords(bit) !== plainWords(first));
    if (facts.length < bits.length || facts.every((bit) => RECORD.test(bit) || YEARS.test(bit))) facts.forEach((bit) => take(bit));
    else take(line);
  }
  // Storylines about the coach: a pinned one, or a line on the team's page.
  const surname = plainWords(first).split(" ").at(-1) ?? "";
  const words = (text: string) => plainWords(text).split(" ");
  // With its capital letter: a coach named Young isn't in "a young bench".
  const about = (text: string) =>
    surname.length > 2 && (text.match(/[\p{L}\p{N}]+/gu) ?? []).some((word) => word.toLowerCase() === surname && /^\p{Lu}/u.test(word));
  // A player with the coach's last name is who a line means, unless it says "coach" or the coach's first name.
  const players = team.players.filter((player) => plainWords(player.last) === surname);
  const named = (text: string) =>
    players.some((player) => words(text).includes(plainWords(player.first))) ||
    (players.length > 0 && !words(text).some((word) => word === "coach" || word === words(first)[0]));
  const own = rail.filter((story) => story.playerId === null && story.side === team.side).map((story) => story.headline);
  for (const text of [...own, ...team.storylines]) if (about(text) && !named(text)) take(text, text.replace(/\.$/, ""));
  return coach;
}
