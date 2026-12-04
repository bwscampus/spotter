import { byNumber, leadColumns, type LivePlayer, type LiveStat } from "@/lib/live/board";

// =============================================================================
// Baseball's (and softball's) "Lineup card" board on real data (Phase 5).
// Uploads give no batting order, only a free-text position ("SS", "P/1B",
// "Pitcher", or nothing) and a starter mark, so the card is derived here:
// pure, so it's tested without a browser.
// =============================================================================

export type BaseballPlayer = Pick<LivePlayer, "jersey" | "position" | "starter">;

export type LineupChart<P> = {
  /** The batting order: spot 1, 2, ... and the position the card shows. */
  order: { player: P; spot: number; pos: string }[];
  /** Everyone who pitches, the starting pitcher first ("SP"), the rest "RP". */
  pitchers: { player: P; label: "SP" | "RP" }[];
  /** Everyone else, in number order. */
  bench: { player: P; pos: string }[];
};

const PITCHER = new Set(["P", "SP", "RP", "RHP", "LHP"]);
/** A starter at one of these means the order holds ten (a DH, softball's DP or EH). */
const TENTH_BAT = new Set(["DH", "DP", "EH"]);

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

/** The short label a bench name shows: "OF", "P/1B", or the first role when the whole is long. */
export function baseballLabel(position: string): string {
  const roles = baseballRoles(position);
  const all = roles.join("/");
  return all.length <= 5 ? all : (roles[0] ?? "");
}

/**
 * The lineup card: the batting order is the starters in the team's saved
 * roster order, up to nine (ten when a starter is a DH, DP or EH); with no
 * starters marked, the first nine who aren't only pitchers. Pitchers are
 * everyone whose position includes pitching, a starter who pitches first
 * ("SP"); a two-way starter is in both. The rest is the bench.
 */
export function lineupChart<P extends BaseballPlayer>(players: readonly P[]): LineupChart<P> {
  const starters = players.filter((p) => p.starter);
  const tenth = starters.some((p) => baseballRoles(p.position).some((r) => TENTH_BAT.has(r)));
  const batters = starters.length ? starters.slice(0, tenth ? 10 : 9) : players.filter((p) => !onlyPitches(p.position)).slice(0, 9);
  const order = batters.map((player, i) => ({ player, spot: i + 1, pos: baseballRoles(player.position)[0] ?? "" }));

  const pitching = players.filter((p) => isPitcher(p.position));
  // The starting pitcher: a starter whose first role is pitching, else any starter who pitches.
  const sp = pitching.find((p) => p.starter && PITCHER.has(baseballRoles(p.position)[0] ?? "")) ?? pitching.find((p) => p.starter);
  const pitchers = [...(sp ? [sp] : []), ...pitching.filter((p) => p !== sp)].map((player) => ({
    player,
    label: player === sp ? ("SP" as const) : ("RP" as const),
  }));

  const bench = players
    .filter((p) => !batters.includes(p) && !pitching.includes(p))
    .sort(byNumber)
    .map((player) => ({ player, pos: baseballLabel(player.position) }));
  return { order, pitchers, bench };
}

function onlyPitches(position: string): boolean {
  const roles = baseballRoles(position);
  return roles.length > 0 && roles.every((r) => PITCHER.has(r));
}

// -----------------------------------------------------------------------------
// Stats: a player's batting or pitching line, whichever their upload led with
// -----------------------------------------------------------------------------

/** Labels only a pitching line carries: a first line with one of these is the pitching line. */
const PITCHING_ONLY = /^(ERA|IP|WHIP|W-L|SV|BAA|OBA)$/i;

type Stats = Pick<LivePlayer, "lead" | "more">;

const isPitchingLine = (stats: LiveStat[]) => stats.some((s) => PITCHING_ONLY.test(s.label));

/** The cells of the later line a short name marks ("Pitch ERA"), the short name taken off. */
function marked(more: LiveStat[], short: RegExp): LiveStat[] {
  return more.filter((s) => short.test(s.label)).map((s) => ({ ...s, label: s.label.replace(short, "") }));
}

/** A player's pitching numbers: their first line if it's pitching, else the "Pitch ..." cells after it. */
export function pitchingStats(p: Stats): LiveStat[] {
  return isPitchingLine(p.lead) ? p.lead : marked(p.more, /^Pitch\s+/);
}

/** A player's batting numbers: their first line unless it's pitching, else the "Bat ..." cells after it. */
export function battingStats(p: Stats): LiveStat[] {
  return isPitchingLine(p.lead) ? marked(p.more, /^Bat\s+/) : p.lead;
}

/** The column heads a group of lines shares: the labels most of them carry, in their order. */
export function statColumns(lines: readonly LiveStat[][], count: number): string[] {
  return leadColumns(
    lines.map((lead) => ({ lead })),
    count,
  );
}
