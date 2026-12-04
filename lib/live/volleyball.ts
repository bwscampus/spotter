import { byNumber, type LivePlayer } from "@/lib/live/board";

// =============================================================================
// Volleyball's "Rotation" board on real data (Phase 5). Uploads give no court
// spots, only a free-text position ("OH", "Libero", "S/OPP", or nothing) and a
// starter mark, so the court is derived here: pure, so it's tested without a
// browser.
// =============================================================================

export type VolleyballPlayer = Pick<LivePlayer, "jersey" | "position" | "starter">;

/** Serving order: I serves first (right back), then II, III ... around the court. */
export const ZONES = ["I", "II", "III", "IV", "V", "VI"] as const;
export type Zone = (typeof ZONES)[number];

/** Where each zone sits, net at the top: front row IV III II, back row V VI I. */
export const COURT_SPOT: Record<Zone, { col: number; row: number }> = {
  IV: { col: 1, row: 1 },
  III: { col: 2, row: 1 },
  II: { col: 3, row: 1 },
  V: { col: 1, row: 2 },
  VI: { col: 2, row: 2 },
  I: { col: 3, row: 2 },
};

export type CourtSpot<P> = { player: P; zone: Zone; col: number; row: number };
export type VolleyballChart<P> = { court: CourtSpot<P>[]; liberos: P[]; bench: P[] };

/** A position as its parts: "S/OPP", "OH, DS", "Setter & Libero". */
function parts(position: string): string[] {
  return position
    .toUpperCase()
    .split(/\s*(?:\/|,|&|\+|;|\|)\s*|\s+AND\s+/)
    .map((p) => p.trim().replace(/\.$/, ""))
    .filter(Boolean);
}

/** One part as a code: words become the code a lineup card uses; codes stay as typed. */
function role(part: string): string | null {
  if (/^(L|LIB|LIBERO)$/.test(part) || /\bLIBERO\b/.test(part)) return "L";
  if (/^(S|SET)$/.test(part) || /\bSETTER\b/.test(part)) return "S";
  if (/^(OH|LS|OUT)$/.test(part) || /\bOUTSIDE\b|\bLEFT SIDE\b/.test(part)) return part === "LS" ? "LS" : "OH";
  if (/^(MB|MH|M|MID)$/.test(part) || /\bMIDDLE\b/.test(part)) return part === "MH" ? "MH" : "MB";
  if (/^(RS|RSH)$/.test(part) || /\bRIGHT SIDE\b/.test(part)) return "RS";
  if (/^(OPP|OP|O)$/.test(part) || /\bOPPOSITE\b/.test(part)) return "OPP";
  if (/^DS$/.test(part) || /\bDEFENSIVE\b/.test(part)) return "DS";
  if (/^(UT|UTIL|U)$/.test(part) || /\bUTILITY\b/.test(part)) return "UT";
  return /^[A-Z]{1,4}$/.test(part) ? part : null;
}

/** A position's roles as codes, in the order typed: "Outside Hitter/Right Side" is ["OH", "RS"]. */
export function volleyballRoles(position: string): string[] {
  return parts(position)
    .map(role)
    .filter((r): r is string => r !== null);
}

/** Whether the position makes a libero ("L", "LIB", "Libero", "DS/L"). */
export function isLibero(position: string): boolean {
  return volleyballRoles(position).includes("L");
}

/** The short label a chip or bench row shows: "OH", "S/OPP", or the first role when the whole is long. */
export function volleyballLabel(position: string): string {
  const roles = volleyballRoles(position);
  const all = roles.join("/");
  return all.length <= 6 ? all : (roles[0] ?? "");
}

/**
 * Where everyone goes: up to six starters who aren't liberos on the court, the
 * liberos apart, everyone else on the bench in number order. Uploads carry no
 * rotation, so the court takes the starters in the team's saved roster order
 * as the serving order (the first is I, the server, then II to VI). With no
 * starters marked, the first six non-liberos take the court.
 */
export function volleyballChart<P extends VolleyballPlayer>(players: readonly P[]): VolleyballChart<P> {
  const liberos = players.filter((p) => isLibero(p.position));
  const others = players.filter((p) => !isLibero(p.position));
  const starters = others.filter((p) => p.starter);
  const onCourt = (starters.length ? starters : others).slice(0, ZONES.length);
  const court = onCourt.map((player, i) => ({ player, zone: ZONES[i], ...COURT_SPOT[ZONES[i]] }));
  const bench = others.filter((p) => !onCourt.includes(p)).sort(byNumber);
  return { court, liberos, bench };
}

/** The court's tracks with a tile open at (col, row): its column wider, its row taller (the approved mockup). Null: all even. */
export function courtTracks(open: { col: number; row: number } | null): { columns: string; rows: string } {
  const track = (n: number, at: number, big: string) => (n === at ? `minmax(0,${big})` : "minmax(0,1fr)");
  return {
    columns: [1, 2, 3].map((c) => track(c, open?.col ?? 0, "1.6fr")).join(" "),
    rows: [1, 2].map((r) => track(r, open?.row ?? 0, "1.8fr")).join(" "),
  };
}
