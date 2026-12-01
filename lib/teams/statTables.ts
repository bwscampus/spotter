import { numberSport, statKeysFor, statLabel, type NumberSport, type StatKey } from "@/lib/cards/sportStats";
import { columnGroups } from "@/lib/stats/columnGroups";
import type { TeamPlayer } from "./detail";

// =============================================================================
// The Stats tab's tables (design: T-Detail), from the stats already saved.
// Football gets one table per group (Passing, Rushing...), each listing only
// the players with a number in it. Basketball, volleyball and hockey get one
// table. Every other sport keeps its stat lines as they were read.
// A number that wasn't in the upload stays blank: nothing is ever filled in.
// =============================================================================

export interface StatTable {
  title: string | null;
  columns: Array<{ key: StatKey; label: string }>;
  rows: TeamPlayer[];
}

export type StatsView = { kind: "numbers"; sport: NumberSport; tables: StatTable[] } | { kind: "lines"; rows: TeamPlayer[] } | { kind: "none" };

/** Football's categories in the design's order (T-Detail), with its spelling. Any other group follows. */
const FOOTBALL_ORDER = ["Passing", "Rushing", "Receiving", "Defence", "Kicking", "Returns"];
const SHOWN_AS: Record<string, string> = { Defence: "Defense" };
const footballRank = (label: string | null) => {
  const at = FOOTBALL_ORDER.indexOf(label ?? "");
  return at === -1 ? FOOTBALL_ORDER.length : at;
};

export function statsView(sport: string, players: readonly TeamPlayer[]): StatsView {
  const kind = numberSport(sport);
  if (!kind) {
    const rows = players.filter((player) => player.lines.length > 0);
    return rows.length > 0 ? { kind: "lines", rows } : { kind: "none" };
  }
  // The columns that any player has a number for, in the sport's own order.
  const present = statKeysFor(kind).filter((key) => players.some((player) => typeof player.stats?.[key] === "number"));
  if (present.length === 0) return { kind: "none" };
  const groups =
    kind === "football"
      ? columnGroups(present, kind)
          .filter((group) => group.label !== "Games")
          .sort((a, b) => footballRank(a.label) - footballRank(b.label))
      : [{ label: null, keys: present }];
  const tables = groups
    .map((group) => ({
      title: group.label === null ? null : (SHOWN_AS[group.label] ?? group.label),
      columns: group.keys.map((key) => ({ key, label: statLabel(kind, key) })),
      rows: players.filter((player) => group.keys.some((key) => typeof player.stats?.[key] === "number")),
    }))
    .filter((table) => table.rows.length > 0);
  return { kind: "numbers", sport: kind, tables };
}
