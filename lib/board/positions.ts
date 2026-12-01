// =============================================================================
// Football positions, as rosters print them, sorted into the groups the board
// is built from. A roster says "QB", "WR/DB", "OT", "ILB", "ATH"; the board
// needs to know which unit a player is on and which box he could fill.
// =============================================================================

export type OffenseGroup = "OL" | "TE" | "RB" | "QB" | "WR";
export type DefenseGroup = "DL" | "LB" | "DB";
export type SpecialGroup = "K" | "P" | "LS";
export type PositionGroup = OffenseGroup | DefenseGroup | SpecialGroup;

export const OFFENSE_GROUPS: readonly OffenseGroup[] = ["OL", "TE", "RB", "QB", "WR"];
export const DEFENSE_GROUPS: readonly DefenseGroup[] = ["DL", "LB", "DB"];
export const SPECIAL_GROUPS: readonly SpecialGroup[] = ["K", "P", "LS"];

/** Each printed position, the group it is in, and the exact box it names when it names one. */
const POSITIONS: Record<string, { group: PositionGroup; slot?: string }> = {
  OL: { group: "OL" },
  OT: { group: "OL", slot: "T" },
  T: { group: "OL", slot: "T" },
  LT: { group: "OL", slot: "LT" },
  RT: { group: "OL", slot: "RT" },
  OG: { group: "OL", slot: "G" },
  G: { group: "OL", slot: "G" },
  LG: { group: "OL", slot: "LG" },
  RG: { group: "OL", slot: "RG" },
  C: { group: "OL", slot: "C" },
  TE: { group: "TE" },
  RB: { group: "RB" },
  HB: { group: "RB" },
  FB: { group: "RB" },
  TB: { group: "RB" },
  WB: { group: "RB" },
  QB: { group: "QB" },
  WR: { group: "WR" },
  SE: { group: "WR" },
  FL: { group: "WR" },
  SB: { group: "WR" },
  DL: { group: "DL" },
  DE: { group: "DL", slot: "DE" },
  EDGE: { group: "DL", slot: "DE" },
  DT: { group: "DL", slot: "DT" },
  NT: { group: "DL", slot: "DT" },
  NG: { group: "DL", slot: "DT" },
  LB: { group: "LB" },
  OLB: { group: "LB", slot: "OLB" },
  ILB: { group: "LB", slot: "MLB" },
  MLB: { group: "LB", slot: "MLB" },
  DB: { group: "DB" },
  CB: { group: "DB", slot: "CB" },
  S: { group: "DB", slot: "S" },
  FS: { group: "DB", slot: "FS" },
  SS: { group: "DB", slot: "SS" },
  NB: { group: "DB", slot: "NB" },
  K: { group: "K" },
  PK: { group: "K" },
  P: { group: "P" },
  LS: { group: "LS" },
};

export interface PositionRole {
  group: PositionGroup;
  slot?: string;
}

/** Every role a printed position names. "WR/DB" is two; "ATH" or a blank is none. */
export function rolesOf(position: string): PositionRole[] {
  const roles: PositionRole[] = [];
  for (const token of position.toUpperCase().split(/[^A-Z]+/)) {
    const role = POSITIONS[token];
    if (role && !roles.some((each) => each.group === role.group && each.slot === role.slot)) roles.push(role);
  }
  return roles;
}

export function playsOffense(roles: readonly PositionRole[]): boolean {
  return roles.some((role) => (OFFENSE_GROUPS as readonly string[]).includes(role.group));
}

export function playsDefense(roles: readonly PositionRole[]): boolean {
  return roles.some((role) => (DEFENSE_GROUPS as readonly string[]).includes(role.group));
}

export function isSpecialist(roles: readonly PositionRole[]): boolean {
  return roles.length > 0 && roles.every((role) => (SPECIAL_GROUPS as readonly string[]).includes(role.group));
}
