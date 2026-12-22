import { byNumber, type LivePlayer } from "@/lib/live/board";
import { baseballRoles, isPitcher, onlyPitches } from "@/lib/live/baseball";
import { footballRoles, type FootballGroup } from "@/lib/live/football";
import { hockeyChart } from "@/lib/live/hockey";
import { volleyballChart } from "@/lib/live/volleyball";
import type { BoardOrder } from "./order";
import { recentName, restLabels, type StatKind } from "./stats";

// =============================================================================
// A team's players in the prep board's sections (Jed, Dec 22). Uploads carry no
// batting order, rotation or lines, so each section starts from the starters
// marked and the roster's order, and the announcer drags to fix it: their
// saved order is applied last. Pure, so it's tested without a browser.
// =============================================================================

/** One player in one section. A two-way player is placed once in each of theirs. */
export type Placed = {
  /** This place's own key, the same wherever it's dragged: the player and the section they started in. */
  id: string;
  /** The place as the saved order names it. */
  entry: string;
  player: LivePlayer;
  /** The position as this section says it ("WR" among the receivers). */
  position: string;
  kind: StatKind | null;
  /** The stats of the section they started in, shown again when they're dragged back. */
  own: StatKind | null;
};
export type Section = {
  key: string;
  name: string;
  /** The black band's stat labels in Rows. */
  labels: string[];
  recent: string;
  /** Each player's place is numbered: a batting or serving order. */
  ordered: boolean;
  /** The ones who start: a filled badge. */
  first: boolean;
  /** Off the resting board; a player shows only while open (offensive linemen, Jed Dec 21). */
  hidden: boolean;
  players: Placed[];
};

type Draft = { key: string; name: string; kind: StatKind | null; ordered?: boolean; first?: boolean; hidden?: boolean };

const who = (player: LivePlayer) => player.who ?? `${player.last.toLowerCase()}|${player.jersey}`;

function section(draft: Draft, players: readonly LivePlayer[], more: (player: LivePlayer) => Partial<Pick<Placed, "position" | "kind">> = () => ({})): Section {
  return {
    key: draft.key,
    name: draft.name,
    labels: draft.kind ? restLabels(draft.kind) : [],
    recent: draft.kind ? recentName(draft.kind) : "",
    ordered: Boolean(draft.ordered),
    first: Boolean(draft.first),
    hidden: Boolean(draft.hidden),
    players: players.map((player) => {
      const { position = player.position, kind = draft.kind } = more(player);
      return { id: `${player.id}:${draft.key}`, entry: `${draft.key}:${who(player)}`, player, position, kind, own: kind };
    }),
  };
}

const startersFirst = (players: readonly LivePlayer[]) => [...players.filter((p) => p.starter), ...players.filter((p) => !p.starter)];

function basketball(players: readonly LivePlayer[]): Section[] {
  const starters = players.filter((p) => p.starter);
  const rest = players.filter((p) => !p.starter).sort(byNumber);
  return [
    section({ key: "start", name: "Starters", kind: "hoops", first: true }, starters),
    // With no starters marked, nobody is called a bench player.
    section({ key: "bench", name: starters.length ? "Bench" : "Players", kind: "hoops" }, rest),
  ];
}

/** Starters at one of these mean the order holds ten (a DH, softball's DP or EH). */
const TENTH_BAT = ["DH", "DP", "EH"];

function baseball(players: readonly LivePlayer[]): Section[] {
  const starters = players.filter((p) => p.starter);
  const size = starters.some((p) => baseballRoles(p.position).some((role) => TENTH_BAT.includes(role))) ? 10 : 9;
  const bats = starters.filter((p) => !onlyPitches(p.position));
  // The starting pitcher bats when the other starters don't fill the order.
  const order = starters.length
    ? starters.filter((p) => bats.includes(p) || bats.length < 9).slice(0, size)
    : players.filter((p) => !onlyPitches(p.position)).slice(0, 9);
  const pitchers = startersFirst(players.filter((p) => isPitcher(p.position)));
  const bench = players.filter((p) => !order.includes(p) && !onlyPitches(p.position)).sort(byNumber);
  return [
    section({ key: "order", name: "Batting order", kind: "bat", ordered: true, first: true }, order),
    section({ key: "bench", name: "Bench", kind: "bat" }, bench),
    section({ key: "pitch", name: "Pitchers", kind: "pitch" }, pitchers),
  ];
}

const FOOTBALL: (Draft & { groups: FootballGroup[] })[] = [
  { key: "qb", name: "Quarterback", kind: "qb", groups: ["QB"] },
  { key: "rb", name: "Running backs", kind: "rush", groups: ["RB"] },
  { key: "wr", name: "Receivers", kind: "rec", groups: ["WR", "TE"] },
  { key: "front", name: "Front seven", kind: "front", groups: ["DL", "LB"] },
  { key: "back", name: "Secondary", kind: "back", groups: ["DB"] },
  { key: "kick", name: "Kickers", kind: "kick", groups: ["K", "P", "LS"] },
];

function football(players: readonly LivePlayer[]): Section[] {
  const roles = new Map(players.map((p) => [p, footballRoles(p.position)]));
  const sections = FOOTBALL.map(({ groups, ...draft }) => {
    const role = (p: LivePlayer) => roles.get(p)!.find((r) => groups.includes(r.group));
    const made = section(draft, startersFirst(players.filter((p) => role(p))), (p) => ({
      position: role(p)!.label,
      kind: role(p)!.group === "P" ? "punt" : draft.kind,
    }));
    return draft.key === "kick" && made.players.some((p) => p.kind === "punt")
      ? { ...made, labels: made.players.every((p) => p.kind === "punt") ? restLabels("punt") : ["FG/AVG", "LNG", "PTS/IN20"] }
      : made;
  });
  const placed = new Set(sections.flatMap((s) => s.players.map((p) => p.player)));
  const left = players.filter((p) => !placed.has(p));
  const line = left.filter((p) => roles.get(p)!.some((r) => r.group === "OL"));
  return [
    ...sections,
    // A position the board can't read, or a returner with no other: nobody goes missing.
    section({ key: "other", name: "Others", kind: null }, startersFirst(left.filter((p) => !line.includes(p)))),
    section({ key: "line", name: "Linemen", kind: null, hidden: true }, startersFirst(line)),
  ];
}

function volleyball(players: readonly LivePlayer[]): Section[] {
  const { court, liberos, bench } = volleyballChart(players);
  return [
    section(
      { key: "six", name: "Starting six", kind: "volley", ordered: true, first: true },
      court.map((spot) => spot.player),
    ),
    section({ key: "libero", name: "Libero", kind: "libero", first: true }, liberos),
    section({ key: "bench", name: "Bench", kind: "volley" }, bench),
  ];
}

function hockey(players: readonly LivePlayer[]): Section[] {
  const groups = hockeyChart(players);
  const of = (test: (id: string) => boolean) => groups.filter((g) => test(g.id)).flatMap((g) => g.slots.flatMap((slot) => (slot ? [slot.player] : [])));
  return [
    ...[1, 2, 3, 4].map((n) =>
      section(
        { key: `line${n}`, name: `Line ${n}`, kind: "skater", first: n === 1 },
        of((id) => id === `L${n}`),
      ),
    ),
    section(
      { key: "pairs", name: "Defense pairs", kind: "skater" },
      of((id) => id.startsWith("D")),
    ),
    section(
      { key: "goalies", name: "Goalies", kind: "goalie" },
      of((id) => id === "G"),
    ),
    section(
      { key: "extra", name: "Extras", kind: "skater" },
      of((id) => id.startsWith("X")),
    ),
  ];
}

const SPORTS: Record<string, (players: readonly LivePlayer[]) => Section[]> = {
  basketball,
  baseball,
  softball: baseball,
  football,
  volleyball,
  ice_hockey: hockey,
};

/** The sports with the prep board. The others keep number rows. */
export const hasPrepBoard = (sport: string): boolean => Object.hasOwn(SPORTS, sport);

/** A team's sections as they start, before anyone is dragged. Empty ones are kept: a player can be dragged into one. */
export const startingSections = (players: readonly LivePlayer[], sport: string): Section[] => SPORTS[sport]?.(players) ?? [];

/** The sections in the announcer's saved order. Anyone the order doesn't know (a new player) goes to the end of the section they start in. */
export function inOrder(sections: Section[], order: BoardOrder | null): Section[] {
  if (!order) return sections;
  const free = new Map(sections.filter((s) => !s.hidden).flatMap((s) => s.players.map((p) => [p.entry, p] as const)));
  const placed = new Map<string, Placed[]>();
  for (const s of sections) {
    const list: Placed[] = [];
    for (const entry of order[s.key] ?? []) {
      const found = free.get(entry);
      // Never the same player twice in one section.
      if (!found || s.hidden || list.some((p) => p.player.id === found.player.id)) continue;
      free.delete(entry);
      list.push(found);
    }
    placed.set(s.key, list);
  }
  return sections.map((s) => {
    if (s.hidden) return s;
    const list = placed.get(s.key)!;
    return { ...s, players: [...list, ...s.players.filter((p) => free.has(p.entry))].map((p) => ({ ...p, kind: kindIn(s, p) })) };
  });
}

/** A player shows the stats of the section they're in now. */
function kindIn(s: Section, p: Placed): StatKind | null {
  return p.entry.startsWith(`${s.key}:`) ? p.own : (SECTION_KINDS[s.key] ?? p.own);
}
const SECTION_KINDS: Record<string, StatKind> = {
  start: "hoops",
  order: "bat",
  pitch: "pitch",
  ...Object.fromEntries(FOOTBALL.map((s) => [s.key, s.kind!])),
  six: "volley",
  libero: "libero",
  goalies: "goalie",
  pairs: "skater",
};

/** What to save for these sections. */
export const orderOf = (sections: readonly Section[]): BoardOrder =>
  Object.fromEntries(sections.filter((s) => !s.hidden).map((s) => [s.key, s.players.map((p) => p.entry)]));

/** The sections with one player moved to a place in a section. Unchanged (the same array) when they're already there, or it holds them already. */
export function moved(sections: Section[], id: string, to: { section: string; index: number }): Section[] {
  const from = sections.find((s) => s.players.some((p) => p.id === id));
  const target = sections.find((s) => s.key === to.section && !s.hidden);
  const placed = from?.players.find((p) => p.id === id);
  if (!from || from.hidden || !target || !placed) return sections;
  if (from !== target && target.players.some((p) => p.player.id === placed.player.id)) return sections;
  const at = from.players.indexOf(placed);
  const list = target.players.filter((p) => p !== placed);
  const index = Math.max(0, Math.min(to.index, list.length));
  if (from === target && index === at) return sections;
  list.splice(index, 0, { ...placed, kind: kindIn(target, placed) });
  return sections.map((s) => (s === target ? { ...s, players: list } : s === from ? { ...s, players: s.players.filter((p) => p !== placed) } : s));
}
