import { byNumber, type LivePlayer } from "@/lib/live/board";
import { baseballRoles, isPitcher, onlyPitches } from "@/lib/live/baseball";
import { footballRoles, type FootballGroup } from "@/lib/live/football";
import { hockeyChart } from "@/lib/live/hockey";
import { volleyballChart } from "@/lib/live/volleyball";
import { goneFrom, type BoardOrder } from "./order";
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
  /** The stats this section shows, for anyone in it. Null: each player keeps their own. */
  kind: StatKind | null;
  /** The black band's stat labels in Rows. */
  labels: string[];
  recent: string;
  /** Each player's place is numbered: a batting or serving order. */
  ordered: boolean;
  /** The ones who start: a filled badge. */
  first: boolean;
  /** Off the resting board; a player shows only while open: offensive linemen (Jed, Dec 21), and in football the other tab's side. */
  hidden: boolean;
  /** Off it on every tab, so never arranged or saved (offensive linemen). */
  fixed: boolean;
  /** Football's tabs: the side these players are on. Null: on both. */
  unit: Unit | null;
  players: Placed[];
};
/** What a football team is doing on the tab that's up: one team's offense faces the other's defense (Jed, Dec 23). */
export type Unit = "offense" | "defense";

type Draft = { key: string; name: string; kind: StatKind | null; ordered?: boolean; first?: boolean; fixed?: boolean; unit?: Unit };

/** Who a player is across roster saves: surname and number. */
export const who = (player: Pick<LivePlayer, "who" | "last" | "jersey">): string => player.who ?? `${player.last.toLowerCase()}|${player.jersey}`;

/** How a player taken off the board is remembered: who they are, and their first name when there's no number to tell brothers apart. */
export const removedAs = (player: LivePlayer): string =>
  (/\d/.test(player.jersey) ? who(player) : `${who(player)}|${player.first.toLowerCase()}`).slice(0, 120);

function section(draft: Draft, players: readonly LivePlayer[], more: (player: LivePlayer) => Partial<Pick<Placed, "position" | "kind">> = () => ({})): Section {
  return {
    key: draft.key,
    name: draft.name,
    kind: draft.kind,
    labels: draft.kind ? restLabels(draft.kind) : [],
    recent: draft.kind ? recentName(draft.kind) : "",
    ordered: Boolean(draft.ordered),
    first: Boolean(draft.first),
    hidden: Boolean(draft.fixed),
    fixed: Boolean(draft.fixed),
    unit: draft.unit ?? null,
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
  { key: "qb", name: "Quarterback", kind: "qb", unit: "offense", groups: ["QB"] },
  { key: "rb", name: "Running backs", kind: "rush", unit: "offense", groups: ["RB"] },
  { key: "wr", name: "Receivers", kind: "rec", unit: "offense", groups: ["WR", "TE"] },
  { key: "front", name: "Front seven", kind: "front", unit: "defense", groups: ["DL", "LB"] },
  { key: "back", name: "Secondary", kind: "back", unit: "defense", groups: ["DB"] },
  // They punt and kick field goals when their own team has the ball (Jed, Dec 23).
  { key: "kick", name: "Kickers", kind: "kick", unit: "offense", groups: ["K", "P", "LS"] },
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
    // A position the board can't read, or a returner with no other: nobody goes missing. They could play either way, so they're on both tabs.
    section({ key: "other", name: "Others", kind: null }, startersFirst(left.filter((p) => !line.includes(p)))),
    section({ key: "line", name: "Linemen", kind: null, fixed: true }, startersFirst(line)),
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

/** The sports whose board has two tabs, one for each team with the ball (Jed, Dec 23). */
export const hasUnits = (sport: string): boolean => sport === "football";

/** The sections with one side resting on the board. The other side's go last: called, a player shows at the bottom of the team, on the tab that's up. */
export function onTab(sections: Section[], unit: Unit | null): Section[] {
  if (!unit) return sections;
  const all = sections.map((s) => ({ ...s, hidden: s.fixed || (s.unit !== null && s.unit !== unit) }));
  return [...all.filter((s) => !s.hidden), ...all.filter((s) => s.hidden)];
}

/** A team's sections as they start, before anyone is dragged. Empty ones are kept: a player can be dragged into one. */
export const startingSections = (players: readonly LivePlayer[], sport: string): Section[] => SPORTS[sport]?.(players) ?? [];

/**
 * Sections filled from the starters marked and the roster's order, not from a position: which of them a player starts in
 * changes when someone else is added or marked a starter, so a saved entry from one still means the player in another.
 */
const FILLED: Record<string, string> = {
  start: "team",
  bench: "team",
  order: "team",
  six: "team",
  line1: "line",
  line2: "line",
  line3: "line",
  line4: "line",
  extra: "line",
};

/** An entry's two halves: the section the player started in, and who they are. */
const halves = (entry: string): [string, string] => [entry.slice(0, entry.indexOf(":")), entry.slice(entry.indexOf(":") + 1)];

/** Whether a saved entry can mean this place, when no place has that very entry. `at`: the section it was saved in. */
function means(entry: string, at: string, place: Placed): boolean {
  const [[was, name], [now, who]] = [halves(entry), halves(place.entry)];
  // Dragged there: they stay, wherever they'd start now. Else only between sections that are filled the same way, so a corrected position still moves a player.
  return name === who && (was !== at || (FILLED[was] !== undefined && FILLED[was] === FILLED[now]));
}

/** Everyone the announcer hasn't taken off this game's board (Jed, Dec 30), for a board without sections. */
export function stillOn(players: readonly LivePlayer[], order: BoardOrder | null | undefined): readonly LivePlayer[] {
  const gone = goneFrom(order);
  return gone.size ? players.filter((player) => !gone.has(removedAs(player))) : players;
}

/** The sections in the announcer's saved order. Anyone the order doesn't know (a new player) goes to the end of the section they start in. */
export function inOrder(sections: Section[], order: BoardOrder | null): Section[] {
  if (!order) return sections;
  const placed = placedIn(sections, order);
  const gone = goneFrom(order);
  // Taken off last, so nobody else's line, rotation or place in the order changes because of it.
  return gone.size ? placed.map((s) => ({ ...s, players: s.players.filter((p) => !gone.has(removedAs(p.player))) })) : placed;
}

function placedIn(sections: Section[], order: BoardOrder): Section[] {
  // A list, not a map: brothers with one surname and no numbers share an entry, and both have to land.
  const free = sections.filter((s) => !s.fixed).flatMap((s) => s.players);
  const slots = sections
    .filter((s) => !s.fixed)
    .flatMap((s) => (order[s.key] ?? []).map((entry) => ({ entry, at: s.key, placed: undefined as Placed | undefined })));
  const fill = (matches: (slot: (typeof slots)[number], place: Placed) => boolean) => {
    for (const slot of slots) {
      if (slot.placed) continue;
      // Never the same player twice in one section.
      const here = new Set(slots.flatMap((s) => (s.at === slot.at && s.placed ? [s.placed.player.id] : [])));
      const i = free.findIndex((place) => matches(slot, place) && !here.has(place.player.id));
      if (i >= 0) [slot.placed] = free.splice(i, 1);
    }
  };
  fill((slot, place) => slot.entry === place.entry);
  fill((slot, place) => means(slot.entry, slot.at, place));
  return sections.map((s) => {
    if (s.fixed) return s;
    const kept = slots.flatMap((slot) => (slot.at === s.key && slot.placed ? [slot.placed] : []));
    const added = s.players.filter((p) => free.includes(p) && !kept.some((k) => k.player.id === p.player.id));
    return { ...s, players: [...kept, ...added].map((p) => ({ ...p, kind: kindIn(s, p) })) };
  });
}

/** A player shows the stats of the section they're in now. */
const kindIn = (s: Section, p: Placed): StatKind | null => (halves(p.entry)[0] === s.key ? p.own : (s.kind ?? p.own));

/** What to save for these sections. */
export const orderOf = (sections: readonly Section[]): BoardOrder =>
  Object.fromEntries(sections.filter((s) => !s.fixed).map((s) => [s.key, s.players.map((p) => p.entry)]));

/** The same, with everyone who's off the board kept in their place beside the same neighbours, so they come back to it. `start`: the sections nobody was dragged in. */
export function orderKeeping(sections: readonly Section[], start: Section[], order: BoardOrder | null | undefined): BoardOrder {
  const made = orderOf(sections);
  const gone = goneFrom(order);
  if (!order || !gone.size) return made;
  for (const { key, players } of placedIn(start, order)) {
    const list = made[key];
    if (!list) continue;
    players.forEach(({ player, entry }, i) => {
      if (!gone.has(removedAs(player))) return;
      const before = players.slice(0, i).findLast((p) => list.includes(p.entry));
      list.splice(before ? list.lastIndexOf(before.entry) + 1 : 0, 0, entry);
    });
  }
  return made;
}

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
