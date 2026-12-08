import type { LivePlayer } from "@/lib/live/board";

// =============================================================================
// Ice hockey's "Line chart" board on real data (Phase 5). Uploads give no
// lines, only a free-text position ("C", "LW/RW", "Defense", or nothing) and a
// starter mark, so the chart is derived here: pure, so it's tested without a
// browser.
// =============================================================================

export type HockeyPlayer = Pick<LivePlayer, "position" | "starter">;

export type HockeySlot<P> = { player: P; label: string } | null;

export type HockeyGroup<P> = {
  /** "L1".."L4", "D1".."D3", "G", "X1".. : unique, and the tile `place` for a group. */
  id: string;
  /** What the group's side label reads. */
  name: string;
  kind: "line" | "pair" | "goalies" | "extras";
  /** The group's places in drawing order; a line is always LW, C, RW, a pair D, D. Null: nobody to put there. */
  slots: HockeySlot<P>[];
};

const LINES = 4;
const PAIRS = 3;
/** How many extras share one row of the chart. */
const EXTRAS_PER_ROW = 4;

type Kind = "F" | "D" | "G";

function parts(position: string): string[] {
  return position
    .toUpperCase()
    .split(/\s*(?:\/|,|&|\+|;|\|)\s*|\s+AND\s+|\s+OR\s+/)
    .map((p) => p.trim().replace(/\.$/, ""))
    .filter(Boolean);
}

/** One part as a line-chart code: "Center" is C, "Left wing" LW, "Defenseman" D, "Goalie" G; W and F stay. */
function role(part: string): string | null {
  if (/^(C|CENT(ER|RE))$/.test(part)) return "C";
  if (/^(LW|LEFT WING(ER)?|L WING)$/.test(part)) return "LW";
  if (/^(RW|RIGHT WING(ER)?|R WING)$/.test(part)) return "RW";
  if (/^(W|WING(ER)?)$/.test(part)) return "W";
  if (/^(F|FWD|FORWARD)$/.test(part)) return "F";
  if (/^(LD|LEFT D|LEFT DEFEN[CS]E(MAN)?)$/.test(part)) return "LD";
  if (/^(RD|RIGHT D|RIGHT DEFEN[CS]E(MAN)?)$/.test(part)) return "RD";
  if (/^(D|DEF|DEFEN[CS]E|DEFEN[CS]EMAN|D-?MAN|BLUELINER)$/.test(part)) return "D";
  if (/^(G|GK|GOALIE|GOALTENDER|GOALKEEPER|NETMINDER)$/.test(part)) return "G";
  return null;
}

/** A position's roles as codes, in the order typed: "C/LW" is ["C", "LW"], "Goalie" ["G"]. */
export function hockeyRoles(position: string): string[] {
  return parts(position)
    .map(role)
    .filter((r): r is string => r !== null);
}

const KIND: Record<string, Kind> = { C: "F", LW: "F", RW: "F", W: "F", F: "F", D: "D", LD: "D", RD: "D", G: "G" };

/** Forward, defense or goalie, from the first role the position names; null when it names none. */
export function hockeyKind(position: string): Kind | null {
  const first = hockeyRoles(position)[0];
  return first ? KIND[first] : null;
}

/** The roles a slot takes first, before anyone of the right kind. */
const FITS: Record<string, string[]> = { C: ["C"], LW: ["LW", "W"], RW: ["RW", "W"], LD: ["LD"], RD: ["RD"] };

/**
 * Fills `rows` (one per group, slot codes in drawing order; `fill` gives the
 * order to try the slots in) from `pool`. Starters go first: each group is
 * filled from the starters left (whose first role fits the slot, then any
 * role, then anyone), then from the rest the same way, so the starters make
 * line 1 / pair 1 whatever their roles.
 */
function fillRows<P extends HockeyPlayer>(rows: string[][], fill: string[], pool: P[], used: Set<P>): (P | null)[][] {
  const tiers = [pool.filter((p) => p.starter), pool.filter((p) => !p.starter)];
  const fits = (p: P, code: string, level: number) => {
    if (level === 2) return true;
    const roles = hockeyRoles(p.position);
    return (level === 0 ? roles.slice(0, 1) : roles).some((r) => (FITS[code] ?? []).includes(r));
  };
  return rows.map((codes) => {
    const row: (P | null)[] = codes.map(() => null);
    const order = fill.map((code) => codes.indexOf(code)).filter((i) => i >= 0);
    for (const tier of tiers) {
      for (const level of [0, 1, 2]) {
        for (const i of order) {
          if (row[i]) continue;
          const pick = tier.find((p) => !used.has(p) && fits(p, codes[i], level));
          if (pick) {
            row[i] = pick;
            used.add(pick);
          }
        }
      }
    }
    return row;
  });
}

/** Tops up a filled chart's empty places with players whose position names no role, starters first. */
function topUp<P extends HockeyPlayer>(rows: (P | null)[][], unknown: P[], used: Set<P>): void {
  const queue = [...unknown.filter((p) => p.starter), ...unknown.filter((p) => !p.starter)].filter((p) => !used.has(p));
  for (const row of rows) {
    for (let i = 0; i < row.length; i++) {
      if (row[i] || !queue.length) continue;
      row[i] = queue.shift()!;
      used.add(row[i]!);
    }
  }
}

/**
 * The line chart: four forward lines (LW, C, RW: centers placed first, then
 * wings, then any forward), three defense pairs, then the goalies, the
 * starting goalie first. Starters fill line 1, pair 1 and the goalie spot
 * first; everyone else goes in the team's saved roster order. A player whose
 * position names nothing fills an empty forward place, then a defense place.
 * Anyone left over goes in the extras, so nobody is missing.
 */
export function hockeyChart<P extends HockeyPlayer>(players: readonly P[]): HockeyGroup<P>[] {
  const used = new Set<P>();
  const of = (kind: Kind | null) => players.filter((p) => hockeyKind(p.position) === kind);
  const unknown = of(null);

  const lines = fillRows(
    Array.from({ length: LINES }, () => ["LW", "C", "RW"]),
    ["C", "LW", "RW"],
    of("F"),
    used,
  );
  topUp(lines, unknown, used);
  const pairs = fillRows(
    Array.from({ length: PAIRS }, () => ["LD", "RD"]),
    ["LD", "RD"],
    of("D"),
    used,
  );
  topUp(pairs, unknown, used);
  const goalies = [...of("G").filter((p) => p.starter), ...of("G").filter((p) => !p.starter)];
  goalies.forEach((p) => used.add(p));
  const extras = players.filter((p) => !used.has(p));

  const groups: HockeyGroup<P>[] = [];
  lines.forEach((row, i) =>
    groups.push({ id: `L${i + 1}`, name: `L${i + 1}`, kind: "line", slots: row.map((p, j) => (p ? { player: p, label: ["LW", "C", "RW"][j] } : null)) }),
  );
  pairs.forEach((row, i) => groups.push({ id: `D${i + 1}`, name: `D${i + 1}`, kind: "pair", slots: row.map((p) => (p ? { player: p, label: "D" } : null)) }));
  if (goalies.length) groups.push({ id: "G", name: "G", kind: "goalies", slots: goalies.map((p, i) => ({ player: p, label: `G${i + 1}` })) });
  for (let i = 0; i < extras.length; i += EXTRAS_PER_ROW) {
    groups.push({
      id: `X${i / EXTRAS_PER_ROW + 1}`,
      name: "EX",
      kind: "extras",
      slots: extras.slice(i, i + EXTRAS_PER_ROW).map((p) => ({ player: p, label: hockeyRoles(p.position)[0] ?? "" })),
    });
  }
  return groups.filter((g) => g.slots.some(Boolean));
}
