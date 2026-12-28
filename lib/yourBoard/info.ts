import type { LiveTeam } from "@/lib/live/board";
import { matchup, type MatchupRow } from "@/lib/live/prep/info";
import { leaders } from "@/lib/live/prep/stats";
import type { Unit } from "@/lib/live/prep/sections";
import { noteWords, TITLES, type CardKind, type TeamCard } from "./contents";
import type { Fact } from "./layout";

// =============================================================================
// A team's own boxes on an uploaded board: the coach, team stats, score by
// quarter, results, the last game and the next one (Jed, Dec 26). From the
// boxes its upload had (a migration still to come) and from the schedule and stats we keep. A box
// with nothing in it isn't drawn. Pure.
// =============================================================================

export type Info = {
  /** The same card every time it's drawn, so one that's open stays open. */
  key: string;
  /** Which kind of fact it is: both teams' of one kind share a card. */
  kind: Exclude<Fact, "rest">;
  title: string;
  lines: string[];
  pairs: [string, string][];
  table: TeamCard["table"];
};

const info = (key: string, title: string, more: Partial<Info>): Info => ({ key, kind: "other", title, lines: [], pairs: [], table: null, ...more });
const filled = (card: Info) => card.lines.length > 0 || card.pairs.length > 0 || card.table !== null;
const site = (at: string) => (at === "at" ? "at " : "");

const LONG: Record<string, string> = { PPG: "Points a game", GF: "Goals a game", GA: "Goals allowed", Allowed: "Allowed", Runs: "Runs a game" };

const played = (team: LiveTeam) => team.results.filter((g) => g.result && !g.today);
/** The first game after today's, or after the last one played. */
function nextGame(team: LiveTeam) {
  const today = team.results.findIndex((g) => g.today);
  const from = today >= 0 ? today + 1 : team.results.findLastIndex((g) => g.result) + 1;
  return team.results.slice(from).find((g) => !g.result) ?? null;
}
export const nextLine = (team: LiveTeam): string | null => {
  const game = nextGame(team);
  return game ? `${site(game.site)}${game.opponent}, ${game.date}` : null;
};

const saved = (team: LiveTeam, unit: Unit | null, kinds: readonly CardKind[]) =>
  (team.cards ?? [])
    .map((card, i) => ({ card, i }))
    .filter(({ card }) => kinds.includes(card.kind) && (!unit || !card.side || card.side === unit))
    .map(({ card, i }) => {
      // Two columns with no heading are a label and its number.
      const pairs = card.table && !card.table.cols.length && card.table.rows.every((row) => row.length === 2) ? (card.table.rows as [string, string][]) : [];
      return info(`c${i}`, card.title, { lines: card.lines, pairs, table: pairs.length ? null : card.table });
    });

/** The next game as the board said it, or from the schedule; `key` is the card that said it. */
export const nextGameOf = (team: LiveTeam): { text: string; key: string } | null => {
  const [said, ...more] = saved(team, null, ["next"]);
  if (said && !more.length && !said.table && !said.pairs.length && said.lines.length === 1) return { text: noteWords(said.lines[0]), key: said.key };
  const line = nextLine(team);
  return line ? { text: line, key: "next" } : null;
};

/**
 * The matchup's rows: what we keep, then every team number both boards had
 * under the same label ("Total yards"). Record and league are in each team's
 * bar already. `from`: the cards whose numbers all went in.
 */
export function matchupRows(
  away: LiveTeam,
  home: LiveTeam,
  units: Record<"away" | "home", Unit | null>,
): { rows: MatchupRow[]; spent: Record<"away" | "home", Set<string>> } {
  const spent = { away: new Set<string>(), home: new Set<string>() };
  const mine = (team: LiveTeam) => saved(team, units[team.side], ["stats"]).filter((card) => card.pairs.length > 0 && !card.lines.length);
  const [a, h] = [mine(away), mine(home)];
  const value = (cards: readonly Info[], label: string) => cards.flatMap((c) => c.pairs).find(([l]) => l.toLowerCase() === label.toLowerCase())?.[1];
  const labels = [...new Set(a.flatMap((c) => c.pairs.map(([l]) => l)))].filter((label) => value(h, label) !== undefined);
  const own = labels.map((label): MatchupRow => ({ label, away: value(a, label)!, home: value(h, label)! }));
  if (own.length >= 3) {
    const shared = (card: Info) => card.pairs.every(([l]) => labels.some((x) => x.toLowerCase() === l.toLowerCase()));
    for (const card of a) if (shared(card)) spent.away.add(card.key);
    for (const card of h) if (shared(card)) spent.home.add(card.key);
  }
  const kept = matchup(away, home);
  const known = kept.filter(({ label }) => label !== "Record" && label !== "League").map((row) => ({ ...row, label: LONG[row.label] ?? row.label }));
  // The boards' own numbers win over the ones we work out: "Points a game" once.
  const same = (x: string, y: string) => x.toLowerCase().slice(0, 5) === y.toLowerCase().slice(0, 5);
  const rows = own.length >= 3 ? [...own, ...known.filter((row) => !own.some((o) => same(o.label, row.label)))] : known.length >= 2 ? known : kept;
  return { rows, spent };
}

/** What one kind of fact is for a team: its boxes, most useful first. */
export function factCards(team: LiveTeam, fact: Exclude<Fact, "rest">, sport: string, unit: Unit | null): Info[] {
  const own = (...kinds: CardKind[]) => saved(team, unit, kinds);
  switch (fact) {
    case "coach": {
      const [first, ...rest] = own("coach");
      // "Dan Prewitt, 6th year, 44-21" is the line we keep; the board's box may already start with it.
      const line = team.coach && !first?.lines.some((l) => noteWords(l).includes(team.coach!.split(",")[0])) ? [team.coach] : [];
      return first ? [{ ...first, lines: [...line, ...first.lines] }, ...rest] : line.length ? [info("coach", TITLES.coach, { lines: line })] : [];
    }
    case "staff":
      return own("staff");
    case "stats": {
      const pairs: [string, string][] = [
        ...team.numbers.filter((n) => n.label !== "League").map((n): [string, string] => [LONG[n.label] ?? n.label, n.value]),
        ...(team.streak ? [["Streak", team.streak] as [string, string]] : []),
      ];
      const cards = own("stats");
      return cards.length ? cards : pairs.length ? [info("stats", TITLES.stats, { pairs })] : [];
    }
    case "quarters":
      return own("quarters");
    case "results": {
      const games = played(team).slice(-9);
      return games.length
        ? [info("results", "Results", { pairs: games.map((g): [string, string] => [`${site(g.site)}${g.opponent}${g.league ? "*" : ""}`, g.result!]) })]
        : [];
    }
    case "schedule":
      return own("schedule");
    case "last": {
      const cards = own("last");
      const game = played(team).at(-1);
      const line = game ? `${game.result} ${site(game.site) || "vs "}${game.opponent}` : null;
      return cards.length ? cards : line ? [info("last", TITLES.last, { lines: [line] })] : [];
    }
    case "next": {
      const cards = own("next");
      const line = nextLine(team);
      return cards.length ? cards : line ? [info("next", TITLES.next, { lines: [line] })] : [];
    }
    case "leaders": {
      const pairs = leaders(team.players, sport);
      return pairs.length ? [info("leaders", "Leaders", { pairs })] : [];
    }
    case "starters": {
      const starters = team.players.filter((p) => p.starter).map((p) => p.jersey);
      return starters.length ? [info("starters", "Starters", { lines: [starters.join(", ")] })] : [];
    }
    case "notes": {
      const cards = own("notes");
      // The team's own storylines are pinned from Create Game; here they're notes, for a board that keeps them apart.
      return cards;
    }
    case "other":
      return own("other");
  }
}

/** Every kind, in the order the rest of them fill what room there is. */
const EVERY: readonly Exclude<Fact, "rest">[] = ["coach", "stats", "quarters", "notes", "staff", "last", "next", "other", "schedule", "results", "leaders"];

/**
 * The boxes for a block, none of them already `used` by another. "rest" is
 * whatever's left; what we worked out ourselves (results, leaders) only comes
 * when it's asked for or there's nothing else, so a full board stays its own.
 */
export function infoFor(team: LiveTeam, shows: readonly Fact[], sport: string, unit: Unit | null, used: Set<string>): Info[] {
  const out: Info[] = [];
  const add = (kind: Exclude<Fact, "rest">) => {
    for (const made of factCards(team, kind, sport, unit)) {
      // The coach's name and years, when the team's bar has them already.
      const card = kind === "coach" && used.has("coach") ? { ...made, lines: made.lines.filter((l) => noteWords(l) !== team.coach) } : made;
      if (!filled(card) || used.has(card.key)) continue;
      used.add(card.key);
      out.push({ ...card, kind });
    }
  };
  for (const fact of shows) if (fact !== "rest") add(fact);
  if (shows.includes("rest")) for (const fact of EVERY) if (fact !== "results" && fact !== "leaders") add(fact);
  return out;
}
