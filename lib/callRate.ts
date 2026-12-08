// =============================================================================
// How often an announcer says a player's name in a game, from the player's
// stat lines (Jed, Oct 3, carried into the new build Dec 2): the players who
// are called most are the ones with better stats. Create Game's "Same or
// similar names" puts them first, and when two who share a name are both
// called a lot, both open.
//
// The old build read structured season numbers (lib/cards/callRate.ts at the
// tag mvp-testrun2-final). The new upload saves each stats row as one line,
// with the sheet's own column names: "Rushing: ATT 88, YDS 455, TD 6",
// "GP 12, PTS 218, REB 74". So this reads those lines: each column a play the
// name is said on counts, with the old build's weights, over games played
// when the line says how many ("GP 12"). Per-game columns ("PPG 18.2",
// "RPG 6.1") already are a rate. A line with no column it knows adds nothing,
// and a player with no stats is 0.
//
// A heuristic. It only ever orders players and decides "both called a lot";
// it never changes what the matcher hears.
// =============================================================================

// =============================================================================
// TUNING: column names (lowercase, letters only) and how many times the name
// is said per one of each.
// =============================================================================

type Weights = Readonly<Record<string, number>>;

/** A carry, a pass, a catch, a tackle, a kick: each one gets the name said. */
const FOOTBALL: Weights = {
  att: 1,
  // Completions-attempts ("C-A 88-140"), read as the attempts.
  ca: 1,
  cmpatt: 1,
  car: 1,
  carries: 1,
  rush: 1,
  rec: 1,
  receptions: 1,
  tkl: 1,
  tackles: 1,
  tot: 1,
  sacks: 1,
  sck: 1,
  int: 1,
  pbu: 1,
  pd: 1,
  ff: 1,
  fr: 1,
  kr: 1,
  pr: 1,
  fga: 1,
  xpa: 1,
  punts: 1,
  punt: 1,
};

/** A shot, a rebound, an assist, a steal, a block or a turnover; two free throws are one trip to the line. */
const BASKETBALL: Weights = {
  fga: 1,
  fta: 0.5,
  reb: 1,
  trb: 1,
  rebounds: 1,
  ast: 1,
  assists: 1,
  stl: 1,
  steals: 1,
  blk: 1,
  blocks: 1,
  tov: 1,
  to: 1,
};

/** Sheets that give only points: about one call per two points (a made shot, and the misses around it). */
const BASKETBALL_POINTS_ONLY = 0.5;

/** A kill, an ace, a dig or a block; a setter's assist only sometimes ("set by"). */
const VOLLEYBALL: Weights = {
  kills: 1,
  k: 1,
  aces: 1,
  sa: 1,
  digs: 1,
  d: 1,
  blocks: 1,
  blk: 1,
  b: 1,
  ast: 0.5,
  assists: 0.5,
  a: 0.5,
};

/** A shot on goal, a goal and an assist (again on the replay), a penalty, a goalie on about a third of his saves. */
const HOCKEY: Weights = {
  sog: 1,
  shots: 1,
  g: 1,
  goals: 1,
  a: 1,
  assists: 1,
  pim: 0.5,
  sv: 0.3,
  saves: 0.3,
};

/** A plate appearance, and a pitcher on about a third of the batters he faces (three an inning). */
const BASEBALL: Weights = {
  ab: 1,
  pa: 1,
  bb: 1,
  ip: 3,
};

const WEIGHTS: Readonly<Record<string, Weights>> = {
  football: FOOTBALL,
  basketball: BASKETBALL,
  volleyball: VOLLEYBALL,
  ice_hockey: HOCKEY,
  baseball: BASEBALL,
  softball: BASEBALL,
};

/** Columns that say how many games were played. Hockey's "G" is goals, so it isn't one there. */
const GAMES = new Set(["gp", "gms", "games", "g"]);

/** Per-game columns, by name: "PPG", "RPG", "Pts/G" (read as "ptsg"). Mapped to the counting column they stand for. */
const PER_GAME: Readonly<Record<string, string>> = {
  ppg: "pts",
  ptsg: "pts",
  rpg: "reb",
  rebg: "reb",
  apg: "ast",
  astg: "ast",
  spg: "stl",
  bpg: "blk",
  kpg: "kills",
  dpg: "digs",
};

// =============================================================================

/** "ATT 88" → ["att", 88]; "C-A 88-140" → ["ca", 140] (the attempts); "YDS 1,412" → ["yds", 1412]. */
function cells(line: string): [string, number][] {
  const body = line.includes(": ") ? line.slice(line.indexOf(": ") + 2) : line;
  const out: [string, number][] = [];
  for (const cell of body.split(/,\s+(?=[^\d\s])/)) {
    const match = /^(.*?)\s+(-?[\d.,]+(?:\s*-\s*[\d.,]+)?)$/.exec(cell.trim());
    if (!match) continue;
    const key = match[1].toLowerCase().replace(/[^a-z]/g, "");
    const numbers = match[2].split("-").map((part) => Number(part.replace(/,/g, "").trim()));
    const value = numbers[numbers.length - 1];
    if (key && Number.isFinite(value) && value >= 0) out.push([key, value]);
  }
  return out;
}

/** Times a game the name comes up, to one decimal; 0 without stats it can read. */
export function callRateFromLines(sport: string, lines: readonly string[]): number {
  const weights = WEIGHTS[sport];
  if (!weights) return 0;
  let total = 0;
  let perGame = 0;
  let games: number | null = null;
  let points = 0;
  let pointsPerGame = 0;
  let counted = false;

  for (const line of lines) {
    for (const [key, value] of cells(line)) {
      if (GAMES.has(key) && !(sport === "ice_hockey" && key === "g")) {
        if (value > 0) games = Math.max(games ?? 0, value);
        continue;
      }
      if (key === "pts" || key === "points") points += value;
      const perGameOf = PER_GAME[key];
      if (perGameOf) {
        if (perGameOf === "pts") pointsPerGame += value;
        else if (weights[perGameOf]) {
          perGame += value * weights[perGameOf];
          counted = true;
        }
        continue;
      }
      if (weights[key]) {
        total += value * weights[key];
        counted = true;
      }
    }
  }

  // Basketball sheets often give only points: a rough count of the shots behind them.
  if (sport === "basketball" && !counted) {
    // A sheet with both PTS and PPG says the same thing twice: the per-game number wins.
    if (pointsPerGame > 0) perGame += pointsPerGame * BASKETBALL_POINTS_ONLY;
    else total += points * BASKETBALL_POINTS_ONLY;
  }

  const rate = perGame + (games ? total / games : total);
  return Math.round(rate * 10) / 10;
}
