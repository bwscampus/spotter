// =============================================================================
// Reading a baseball or softball position (Phase 5). Uploads give only free
// text ("SS", "P/1B", "Pitcher", or nothing); this reads it into codes, and the
// prep board's sections (./prep/sections.ts) place everyone by them.
// =============================================================================

const PITCHER = new Set(["P", "SP", "RP", "RHP", "LHP"]);

function parts(position: string): string[] {
  return position
    .toUpperCase()
    .split(/\s*(?:\/|,|&|\+|;|\|)\s*|\s+AND\s+/)
    .map((p) => p.trim().replace(/\.$/, ""))
    .filter(Boolean);
}

/** One part as a scorecard code: "Shortstop" is SS, "Right-handed pitcher" RHP; codes stay as typed. */
function role(part: string): string | null {
  if (/^(RHP|LHP|SP|RP|P)$/.test(part)) return part;
  if (/\bRIGHT[- ]?HAND(ED)?\b.*\bPITCHER\b/.test(part)) return "RHP";
  if (/\bLEFT[- ]?HAND(ED)?\b.*\bPITCHER\b/.test(part)) return "LHP";
  if (/\bPITCHER\b|^PITCHING$/.test(part)) return "P";
  if (/^(C|CATCHER)$/.test(part)) return "C";
  if (/^(1B|FIRST|FIRST BASE|FIRST BASEMAN)$/.test(part)) return "1B";
  if (/^(2B|SECOND|SECOND BASE|SECOND BASEMAN)$/.test(part)) return "2B";
  if (/^(3B|THIRD|THIRD BASE|THIRD BASEMAN)$/.test(part)) return "3B";
  if (/^(SS|SHORTSTOP|SHORT STOP|SHORT)$/.test(part)) return "SS";
  if (/^(LF|LEFT FIELD|LEFT FIELDER)$/.test(part)) return "LF";
  if (/^(CF|CENT(ER|RE) FIELD|CENT(ER|RE) FIELDER)$/.test(part)) return "CF";
  if (/^(RF|RIGHT FIELD|RIGHT FIELDER)$/.test(part)) return "RF";
  if (/^(DH|DESIGNATED HITTER)$/.test(part)) return "DH";
  if (/^(DP|DESIGNATED PLAYER)$/.test(part)) return "DP";
  if (/^(EH|EXTRA HITTER)$/.test(part)) return "EH";
  if (/^(IF|INF|INFIELD|INFIELDER)$/.test(part)) return "IF";
  if (/^(OF|OUTFIELD|OUTFIELDER)$/.test(part)) return "OF";
  if (/^(UT|UTL|UTIL|UTILITY)$/.test(part)) return "UT";
  return /^[A-Z0-9]{1,4}$/.test(part) ? part : null;
}

/** A position's roles as codes, in the order typed: "P/1B" is ["P", "1B"], "Catcher" ["C"]. */
export function baseballRoles(position: string): string[] {
  return parts(position)
    .map(role)
    .filter((r): r is string => r !== null);
}

/** Whether the player pitches at all ("P", "RHP", "SS/P", "Pitcher"). */
export function isPitcher(position: string): boolean {
  return baseballRoles(position).some((r) => PITCHER.has(r));
}

/** Whether pitching is all they do. */
export function onlyPitches(position: string): boolean {
  const roles = baseballRoles(position);
  return roles.length > 0 && roles.every((r) => PITCHER.has(r));
}
