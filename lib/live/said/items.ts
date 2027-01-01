import type { LiveGame } from "@/lib/server/repo/live";
import type { LiveTeam } from "@/lib/live/board";
import { sideFacts } from "@/lib/live/prep/info";
import { everyKind, playerNumbers } from "@/lib/live/prep/stats";
import { noteWords } from "@/lib/yourBoard/contents";
import { conceptOf, formOf, groupOf, type Form } from "./stats";
import { table } from "./words";

// =============================================================================
// What can go gray, and the one name each of them has (Jed, Jan 1). Clicks and
// voice share these names, so there's one list and one gray; and both laptops
// in a booth work out the same name from the same game, so only a short id of
// it ever crosses between them, never its words (TECH_RULES, the booth relay).
//
//   stat|<player>|<season, last5 or lastgame>|<stat>|<avg, total, rate, pair>
//   fact|<player>|<its words>
//   story|<the storyline's key>
//   team|<home or away>|<the label>
//   note|<home or away>|<its words>
//
// A stat's value isn't in its name: Refresh info keeps what was gray.
// =============================================================================

const tidy = (text: string) =>
  noteWords(text)
    .replace(/^\*\s*/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, "");

export const storyKey = (key: string) => `story|${key}`;
export const factKey = (playerId: string, text: string) => `fact|${playerId}|${tidy(text)}`;
export const noteKey = (side: string, text: string) => `note|${side}|${tidy(text)}`;

/** The team stats' labels on an uploaded board, as our own board names them. */
const TEAM_LABELS = table({
  "points a game": "ppg",
  "points per game": "ppg",
  "goals a game": "gf",
  "goals allowed": "ga",
  "runs a game": "runs",
  conference: "league",
  away: "road",
});
export const teamKey = (side: string, label: string) => `team|${side}|${TEAM_LABELS[tidy(label)] ?? tidy(label)}`;

/** "season", "last5", "lastgame", or null for a row nobody says ("Career"). */
function spanOf(row: string): string | null {
  const n = row.match(/^last (\d+)$/i);
  if (n) return `last${n[1]}`;
  return /^(season|totals)$/i.test(row) ? "season" : /^last game$/i.test(row) ? "lastgame" : null;
}

/** A stat's name. One the voice doesn't know keeps its row and label, for clicks. */
export function statKey(playerId: string, sport: string, row: string, label: string, value: string, group: string | null, averages: boolean): string {
  const span = spanOf(row);
  const concept = conceptOf(label, sport, group);
  if (!span || !concept) return `stat|${playerId}|${tidy(row)}|${group ? `${group}.` : ""}${tidy(label)}`;
  const form: Form =
    /^totals$/i.test(row) || span === "lastgame" ? plainForm(formOf(concept, label, "1", sport, false)) : formOf(concept, label, value, sport, averages);
  return `stat|${playerId}|${span}|${concept}|${form}`;
}
/** One game, or a season's sum, is never an average. */
const plainForm = (form: Form): Form => (form === "avg" ? "total" : form);

/** The names of a table's cells, for the element that draws each. */
export function tableKeys(
  playerId: string,
  sport: string,
  table: { cols: readonly { label: string }[]; rows: readonly { name: string }[] },
): (row: string, at: number, value: string) => string {
  const group = groupOf(
    table.cols.map((col) => col.label),
    sport,
  );
  const averages = table.rows.some((row) => row.name === "Totals");
  return (row, at, value) => statKey(playerId, sport, row, table.cols[at].label, value, group, averages && row !== "Totals" && row !== "Last game");
}

/** A player's season stats shown with no table: a tile's own line on a template board. */
export function lineKeys(playerId: string, sport: string, labels: readonly string[]): (label: string, value: string) => string {
  const group = groupOf(labels, sport);
  return (label, value) => statKey(playerId, sport, "Season", label, value, group, false);
}

/** What the side boards' leader lines count, as the stat on the player's tile. */
const LEADS: Record<string, Record<string, [string, string | null]>> = {
  basketball: { points: ["PTS", null], rebounds: ["REB", null], assists: ["AST", null] },
  baseball: { "home runs": ["HR", "bat"], rbi: ["RBI", "bat"], strikeouts: ["K", "pitch"] },
  football: {
    passing: ["YDS", "pass"],
    rushing: ["YDS", "rush"],
    rush: ["YDS", "rush"],
    receiving: ["YDS", "rec"],
    rec: ["YDS", "rec"],
    tackles: ["TKL", "def"],
    tkl: ["TKL", "def"],
    sacks: ["SCK", "def"],
  },
  volleyball: { kills: ["K", null], digs: ["D", null], blocks: ["BLK", null] },
  ice_hockey: { goals: ["G", null], assists: ["A", null], points: ["PTS", null] },
};
LEADS.softball = LEADS.baseball;
LEADS.soccer = LEADS.lacrosse = LEADS.water_polo = LEADS.ice_hockey;

/**
 * A leader line's name: the same as that player's own stat (Jed, Jan 1: voice grays both). One with two names on it,
 * or a name that isn't one player's, is the team's own line, for clicks.
 */
export function leaderKey(team: LiveTeam, sport: string, label: string, value: string): string {
  const own = `team|${team.side}|lead ${tidy(label)}`;
  const said = value.match(/^(.*\S)\s+([+-]?[\d.,]+%?)$/);
  const stat = table(LEADS[sport])[tidy(label)];
  const players = said ? team.players.filter((player) => player.last === said[1]) : [];
  if (!said || !stat) return own;
  const keys = players.flatMap((player) =>
    statsOf(player.id, sport, player).filter(
      (item) => item.value === said[2] && item.key.startsWith(`stat|${player.id}|season|${conceptOf(stat[0], sport, stat[1])}|`),
    ),
  );
  return keys.length === 1 ? keys[0].key : own;
}

export type Item = { key: string; value: string };

const kept = new WeakMap<object, Map<string, Item[]>>();
/** Every cell of a player's tables. Worked out once: a leader line looks them up again on every draw. */
function statsOf(playerId: string, sport: string, player: LiveTeam["players"][number]): Item[] {
  let made = kept.get(player);
  if (!made) kept.set(player, (made = new Map()));
  let items = made.get(sport);
  if (!items) {
    // A section picks its columns (a libero's has the serves received), so every section a player could stand in.
    const all = new Map<string, Item>();
    for (const kind of [null, ...everyKind(sport)]) {
      for (const table of playerNumbers(player, kind, sport).tables) {
        const keyOf = tableKeys(playerId, sport, table);
        for (const row of table.rows) {
          row.cells.forEach((cell, i) => {
            if (cell === null) return;
            const key = keyOf(row.name, i, cell);
            if (!all.has(key)) all.set(key, { key, value: cell });
          });
        }
      }
    }
    items = [...all.values()];
    made.set(sport, items);
  }
  return items;
}

/**
 * Everything voice can gray in a game, but its storylines: every player's stats and facts, and both side boards' numbers and
 * leaders. Worked out from the game, not from what one board draws, so a partner's board gets what this one doesn't show.
 */
export function itemsOf(game: Pick<LiveGame, "away" | "home" | "sport">): Item[] {
  const facts = sideFacts(game.away, game.home, game.sport);
  return [game.away, game.home].flatMap((team) => [
    ...facts[team.side].stats.flatMap(({ label, value }) => (value ? [{ key: teamKey(team.side, label), value }] : [])),
    ...team.players.flatMap((player) => [
      ...statsOf(player.id, game.sport, player),
      ...player.facts.map((fact) => ({ key: factKey(player.id, fact), value: fact })),
    ]),
  ]);
}

/** The players on a side board's leader lines: their number can go gray with their tile on the other football tab. */
export function leaderKeys(game: Pick<LiveGame, "away" | "home" | "sport">): Set<string> {
  const facts = sideFacts(game.away, game.home, game.sport);
  return new Set(
    [game.away, game.home].flatMap((team) =>
      facts[team.side].leaders.flatMap(({ label, value }) => (value ? [leaderKey(team, game.sport, label, value)] : [])),
    ),
  );
}

/** How long a short id is, and what it's made of: checked again on the server (lib/booth/wire.ts). */
export const ID = /^[0-9a-z]{11}$/;

/** A name's short id: the same on every laptop, and nothing can be read back from it. */
export function shortId(key: string): string {
  // cyrb53 (public domain): 53 bits, so two of a game's few thousand names never meet.
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < key.length; i++) {
    const code = key.charCodeAt(i);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, "0");
}
