import { findCrossPlayerCollisions, buildGameWatchlist, type GamePlayer } from "@/lib/rosters/buildWatchlist";
import { spokenForms } from "@/lib/rosters/spokenForms";
import { STAR_KEEP_RATIO } from "@/lib/matching/stars";

// =============================================================================
// Create Game's "Same or similar names" (SPEC, Create Game; Jed, Dec 2):
// players across the two teams, or on one team, whose last names are the same
// or sound alike, because announcers mostly say last names. "Sound alike" is
// the matcher's own scoring (findCrossPlayerCollisions), at the "close" ratio
// the old roster review used, so the list names what the live board could
// actually mix up.
//
// In each group the player with better stats comes first: the one whose name
// comes up most often in a game (the call rate). Said alone, the last name
// opens the announcer's pick, or every player in the group until there is one
// (Jed, Dec 3; it was the better-stats player until then).
// When two players are both called a lot (the lower at STAR_KEEP_RATIO of the
// higher or more), both open and there is nothing to pick (Jed, Dec 2: "if
// they both have good stats, then I guess they just both open").
// =============================================================================

/** A score this fraction of the matcher's threshold counts as "sounds alike" (the old roster review's CLOSE_RATIO). */
export const SOUNDS_ALIKE_RATIO = 0.9;

export type Side = "home" | "away";

export interface NamePlayer {
  /** roster_players.id */
  id: string;
  jersey: string | null;
  first: string | null;
  last: string;
  side: Side;
  /** Times a game the name comes up, from season stats. 0 without stats. */
  callRate: number;
  /** The player's first stat line, shown beside the name ("PTS 18.2, REB 6.1"), or null. */
  statLine?: string | null;
}

/** A player as Create Game reads them for one team, before it knows which line the team is in. */
export type TeamPlayer = Omit<NamePlayer, "side">;

export interface NameGroup {
  /** Stable across renders: the group's player ids, sorted. */
  key: string;
  /** Better stats first; ties keep home before away, then roster order. */
  players: NamePlayer[];
  /** Every player is called a lot, so they all open and there is no pick. */
  allOpen: boolean;
}

/** Groups of two or more players whose last names are the same or sound alike. Empty when there are none. */
export function findSameNames(home: readonly NamePlayer[], away: readonly NamePlayer[]): NameGroup[] {
  const all = [...home, ...away];
  const asGame = (player: NamePlayer): GamePlayer & { rosterId: string } => ({
    jersey: player.jersey,
    first_name: player.first,
    last_name: player.last,
    spoken_forms: spokenForms(player.last),
    rosterId: player.id,
  });
  const { entries } = buildGameWatchlist(home.map(asGame), away.map(asGame));

  // Union-find over player ids: one watchlist entry is one shared last name;
  // a collision joins two entries that sound alike.
  const parent = new Map(all.map((player) => [player.id, player.id]));
  const root = (id: string): string => {
    let at = id;
    while (parent.get(at) !== at) at = parent.get(at)!;
    return at;
  };
  const join = (a: string, b: string) => parent.set(root(a), root(b));

  const idsOf = new Map<string, string[]>();
  for (const entry of entries) {
    const ids = (entry.players ?? []).map((player) => player.rosterId).filter((id): id is string => Boolean(id));
    idsOf.set(entry.name, ids);
    for (const id of ids.slice(1)) join(ids[0], id);
  }
  for (const { a, b } of findCrossPlayerCollisions(entries, SOUNDS_ALIKE_RATIO)) {
    const left = idsOf.get(a)?.[0];
    const right = idsOf.get(b)?.[0];
    if (left && right) join(left, right);
  }

  const order = new Map(all.map((player, index) => [player.id, index]));
  const byRoot = new Map<string, NamePlayer[]>();
  for (const player of all) {
    const key = root(player.id);
    byRoot.set(key, [...(byRoot.get(key) ?? []), player]);
  }

  return [...byRoot.values()]
    .filter((players) => players.length > 1)
    .map((players) => {
      const sorted = [...players].sort((x, y) => y.callRate - x.callRate || order.get(x.id)! - order.get(y.id)!);
      return {
        key: sorted
          .map((player) => player.id)
          .sort()
          .join(":"),
        players: sorted,
        allOpen: allCalledALot(sorted),
      };
    })
    .sort((x, y) => y.players[0].callRate - x.players[0].callRate || order.get(x.players[0].id)! - order.get(y.players[0].id)!);
}

/** Every player has stats, and the least called is at STAR_KEEP_RATIO of the most called or more. */
function allCalledALot(sorted: readonly NamePlayer[]): boolean {
  const top = sorted[0].callRate;
  const bottom = sorted[sorted.length - 1].callRate;
  return top > 0 && bottom > 0 && bottom >= top * STAR_KEEP_RATIO;
}

/**
 * Who opens on the last name alone: everyone when they're all called a lot,
 * else the pick, else everyone until there is one (Jed, Dec 3: "Always both is
 * if a user doesn't pick which should pop up").
 */
export function opensFirst(group: NameGroup, pick: string | undefined): string[] {
  if (!group.allOpen && pick && group.players.some((player) => player.id === pick)) return [pick];
  return group.players.map((player) => player.id);
}
