// =============================================================================
// Where each football player goes on the live boards (Phase 5, Jed, Dec 3).
// Real rosters carry no depth chart: only a free-text position from the upload
// ("QB", "WR/DB", "Linebacker", "") and a starter flag. These pure functions
// read the position into roles, then derive the unit boxes (two-deep by
// position group) and the formation (eleven a side at named spots), so every
// player has a place on the board and no one goes missing.
// =============================================================================

export type FootballGroup = "QB" | "RB" | "WR" | "TE" | "OL" | "DL" | "LB" | "DB" | "K" | "P" | "LS" | "KR" | "PR";
export type FootballUnit = "offense" | "defense" | "special";

/** One thing a player plays: the position group, the label a chart shows ("DE", "C", "FS"), and its unit. */
export type FootballRole = { group: FootballGroup; label: string; unit: FootballUnit };

const UNIT: Record<FootballGroup, FootballUnit> = {
  QB: "offense",
  RB: "offense",
  WR: "offense",
  TE: "offense",
  OL: "offense",
  DL: "defense",
  LB: "defense",
  DB: "defense",
  K: "special",
  P: "special",
  LS: "special",
  KR: "special",
  PR: "special",
};

/** What each spelling means: [group, label]. A word can mean two things (a high-school "Lineman" plays both lines). */
const WORDS: Record<string, [FootballGroup, string][]> = {};
function words(group: FootballGroup, label: string, ...spellings: string[]) {
  for (const s of spellings) (WORDS[s] ??= []).push([group, label]);
}
words("QB", "QB", "QB", "QUARTERBACK");
words("RB", "RB", "RB", "RUNNING BACK", "RUNNINGBACK");
words("RB", "HB", "HB", "HALFBACK", "HALF BACK");
words("RB", "TB", "TB", "TAILBACK");
words("RB", "FB", "FB", "FULLBACK", "FULL BACK");
words("RB", "SB", "SB", "SLOTBACK");
words("RB", "WB", "WB", "WINGBACK");
words("WR", "WR", "WR", "WO", "WIDE RECEIVER", "RECEIVER", "WIDEOUT", "WIDE OUT");
words("WR", "X", "X", "SE", "SPLIT END");
words("WR", "Z", "Z", "FL", "FLANKER");
words("WR", "H", "SL", "SLOT", "SLOT RECEIVER");
words("TE", "TE", "TE", "Y", "TIGHT END", "TIGHTEND");
words("TE", "H", "H", "HBACK", "H BACK");
words("OL", "OL", "OL", "OLINE", "OFFENSIVE LINE", "OFFENSIVE LINEMAN");
words("OL", "T", "T", "OT", "TACKLE", "OFFENSIVE TACKLE");
words("OL", "G", "G", "OG", "GUARD", "OFFENSIVE GUARD");
words("OL", "C", "C", "OC", "CENTER", "CENTRE");
words("OL", "LT", "LT", "LEFT TACKLE");
words("OL", "LG", "LG", "LEFT GUARD");
words("OL", "RG", "RG", "RIGHT GUARD");
words("OL", "RT", "RT", "RIGHT TACKLE");
words("OL", "OL", "LINEMAN", "LINE", "OL DL");
words("DL", "DL", "LINEMAN", "LINE", "OL DL");
words("DL", "DL", "DL", "DLINE", "DEFENSIVE LINE", "DEFENSIVE LINEMAN");
words("DL", "DE", "DE", "EDGE", "DEFENSIVE END");
words("DL", "DT", "DT", "DEFENSIVE TACKLE");
words("DL", "NT", "NT", "NG", "NOSE", "NOSE TACKLE", "NOSE GUARD");
words("LB", "LB", "LB", "LINEBACKER", "BACKER");
words("LB", "OLB", "OLB", "OUTSIDE LINEBACKER");
words("LB", "ILB", "ILB", "INSIDE LINEBACKER");
words("LB", "MLB", "MLB", "MIKE", "MIDDLE LINEBACKER");
words("LB", "WLB", "WLB", "WILL");
words("LB", "SLB", "SLB", "SAM");
words("DB", "DB", "DB", "DEFENSIVE BACK");
words("DB", "CB", "CB", "CORNER", "CORNERBACK");
words("DB", "S", "S", "SAF", "SAFETY", "ROVER");
words("DB", "FS", "FS", "FREE SAFETY");
words("DB", "SS", "SS", "STRONG SAFETY");
words("DB", "NB", "NB", "NICKEL", "NICKELBACK", "NICKEL BACK");
words("K", "K", "K", "PK", "KICKER", "PLACEKICKER", "PLACE KICKER");
words("P", "P", "P", "PUNTER");
words("LS", "LS", "LS", "SNAPPER", "LONG SNAPPER");
words("KR", "KR", "KR", "RET", "RETURNER", "KICK RETURNER");
words("PR", "PR", "PR", "PUNT RETURNER");

/**
 * The roles a free-text position names, in the order written, one per group.
 * "WR/DB" is a receiver and a defensive back; "Outside Linebacker" is an OLB;
 * "ATH", "Athlete" and "" name none.
 */
export function footballRoles(position: string | null | undefined): FootballRole[] {
  const text = (position ?? "")
    .toUpperCase()
    .replace(/\b([OD])[\s.-]+LINE(MAN|MEN)?\b/g, "$1LINE")
    .replace(/\./g, "")
    .replace(/[^A-Z\s]+|\s+AND\s+/g, "/");
  const roles: FootballRole[] = [];
  const add = (found: [FootballGroup, string][]) => {
    for (const [group, label] of found) if (!roles.some((r) => r.group === group)) roles.push({ group, label, unit: UNIT[group] });
  };
  for (const raw of text.split("/")) {
    const part = raw.trim().replace(/\s+/g, " ");
    if (!part) continue;
    const whole = WORDS[part] ?? WORDS[part.replace(/S$/, "")];
    if (whole) add(whole);
    // "WR DB", or a phrase the table doesn't know whole: each word on its own.
    else for (const word of part.split(" ")) if (WORDS[word]) add(WORDS[word]);
  }
  return roles;
}

// -----------------------------------------------------------------------------
// Unit boxes: two-deep by position group
// -----------------------------------------------------------------------------

/** A player in one place on a chart, with the label it shows there. */
export type Placed<P> = { player: P; label: string; group: FootballGroup | null };

type Positioned = { position: string; starter: boolean };

/** The player's role in a unit: the first one written for it ("WR/TE" is a receiver on the offense chart, not also a tight end). */
function roleIn(roles: FootballRole[], unit: FootballUnit): FootballRole | undefined {
  return roles.find((r) => r.unit === unit);
}

/**
 * Who goes in a box of these groups, two-deep: starters first, then everyone
 * else, each in the box's group order and then roster order (so a QB/RB box
 * reads QB1, RB1, QB2, RB2). A player stands in the box once, by the first
 * role they have there; on offense and defense that's their first role in the
 * unit, so a two-way "WR/DB" is a receiver on offense and a back on defense.
 */
export function twoDeep<P extends Positioned>(players: readonly P[], groups: readonly FootballGroup[]): Placed<P>[] {
  const picked: { placed: Placed<P>; starter: boolean; group: number; at: number }[] = [];
  players.forEach((player, at) => {
    const roles = footballRoles(player.position);
    const role = roles.find((r) => groups.includes(r.group) && (r.unit === "special" || r === roleIn(roles, r.unit)));
    if (role) picked.push({ placed: { player, label: role.label, group: role.group }, starter: player.starter, group: groups.indexOf(role.group), at });
  });
  picked.sort((a, b) => Number(b.starter) - Number(a.starter) || a.group - b.group || a.at - b.at);
  return picked.map((p) => p.placed);
}

/** Players whose position names no role ("ATH", "", anything unknown): the "Others" box, starters first, so no one is missing. */
export function unplaced<P extends Positioned>(players: readonly P[]): Placed<P>[] {
  const out = players.filter((p) => footballRoles(p.position).length === 0);
  return [...out.filter((p) => p.starter), ...out.filter((p) => !p.starter)].map((player) => ({
    player,
    label: player.position.trim(),
    group: null,
  }));
}

/** One box on the unit chart: the groups in it, how wide it is (of 4) and how many chips across, and how many it shows. */
export type UnitBox<P> = { key: string; name: string; span: 2 | 4; cols: number; cap: number; players: Placed<P>[] };
export type UnitRow<P> = { weight: number; boxes: UnitBox<P>[] };

type BoxSpec = { key: string; name: string; groups: FootballGroup[]; span: 2 | 4; cols: number };
const box = (key: string, name: string, groups: FootballGroup[], span: 2 | 4): BoxSpec => ({ key, name, groups, span, cols: span });

/** Jed's spotting board: the line across the top, the backs and receivers, then the tight ends with the kickers (offense) or the returners (defense). Row heights by weight. */
const UNIT_ROWS: Record<"offense" | "defense", { weight: number; boxes: BoxSpec[] }[]> = {
  offense: [
    { weight: 2, boxes: [box("ol", "OL", ["OL"], 4)] },
    { weight: 2.4, boxes: [box("qbrb", "QB/RB", ["QB", "RB"], 2), box("wr", "WR", ["WR"], 2)] },
    { weight: 1.2, boxes: [box("tekp", "TE K/P", ["TE", "K", "P", "LS"], 4)] },
  ],
  defense: [
    { weight: 2, boxes: [box("dl", "DL", ["DL"], 4)] },
    { weight: 2.4, boxes: [box("lb", "LB", ["LB"], 2), box("db", "DB", ["DB"], 2)] },
    { weight: 1.2, boxes: [box("krpr", "KR/PR", ["KR", "PR"], 4)] },
  ],
};

/** Rows of chips a half of the board holds (at 1280x800) before a chip is too short for its number and name; the rows share them by weight. */
export const CHIP_ROWS = 8;

/**
 * The unit chart for one team: its boxes, two-deep, plus an "Others" box for
 * players whose position names no role. An empty box is left out (its
 * neighbour takes the whole row) and so is an empty row. Each box shows as
 * many chips as its share of the rows holds (`cap`); the rest are still drawn,
 * hidden, so naming one still opens them.
 */
export function unitBoxes<P extends Positioned>(players: readonly P[], unit: "offense" | "defense", chipRows = CHIP_ROWS): UnitRow<P>[] {
  const rows = UNIT_ROWS[unit].map((r) => ({
    weight: r.weight,
    boxes: r.boxes.map((b) => ({ spec: b, players: twoDeep(players, b.groups) })).filter((b) => b.players.length),
  }));
  const others = unplaced(players);
  if (others.length) rows.push({ weight: 1.2, boxes: [{ spec: box("others", "Others", [], 4), players: others }] });
  const shown = rows.filter((r) => r.boxes.length);
  const total = shown.reduce((n, r) => n + r.weight, 0);
  return shown.map((r) => {
    const chips = Math.max(1, Math.floor((chipRows * r.weight) / total));
    return {
      weight: r.weight,
      boxes: r.boxes.map(({ spec, players: placed }) => {
        const span = r.boxes.length === 1 ? 4 : spec.span;
        const cols = (spec.cols * span) / spec.span;
        return { key: spec.key, name: spec.name, span, cols, cap: cols * chips, players: placed };
      }),
    };
  });
}

// -----------------------------------------------------------------------------
// The formation: eleven a side at named spots
// -----------------------------------------------------------------------------

/** One spot in a base formation: depth from the line of scrimmage (0 = on it), column 1-8 left to right, the groups that may stand there in order, and the labels that belong there first. */
export type FormationSpot = { key: string; label: string; depth: 0 | 1 | 2; col: number; fits: FootballGroup[]; exact: string[] };

export const FORMATION_COLUMNS = 8;

const spot = (key: string, depth: 0 | 1 | 2, col: number, fits: FootballGroup[], exact: string[], label = key): FormationSpot => ({
  key,
  label,
  depth,
  col,
  fits,
  exact,
});

/** A base offense, as broadcasters' formation charts draw it: X, the line, a tight end and Z on the line; the slot and QB a step back; the back behind. In fill order. */
export const OFFENSE_SPOTS: FormationSpot[] = [
  spot("LT", 0, 2, ["OL"], ["LT", "T"]),
  spot("LG", 0, 3, ["OL"], ["LG", "G"]),
  spot("C", 0, 4, ["OL"], ["C"]),
  spot("RG", 0, 5, ["OL"], ["RG", "G"]),
  spot("RT", 0, 6, ["OL"], ["RT", "T"]),
  spot("QB", 1, 4, ["QB"], ["QB"]),
  spot("RB", 2, 4, ["RB"], ["RB", "TB", "HB", "FB", "SB", "WB"]),
  spot("X", 0, 1, ["WR"], ["X"]),
  spot("Z", 0, 8, ["WR"], ["Z"]),
  spot("TE", 0, 7, ["TE", "WR"], ["TE"]),
  spot("H", 1, 2, ["WR", "TE", "RB"], ["H"]),
];

/** A base 4-3: corners and the four linemen on the line, three backers, two safeties deep. In fill order. */
export const DEFENSE_SPOTS: FormationSpot[] = [
  spot("DE1", 0, 3, ["DL", "LB"], ["DE"], "DE"),
  spot("DT1", 0, 4, ["DL"], ["DT", "NT"], "DT"),
  spot("DT2", 0, 5, ["DL"], ["DT", "NT"], "DT"),
  spot("DE2", 0, 6, ["DL", "LB"], ["DE"], "DE"),
  spot("WLB", 1, 2, ["LB", "DB"], ["WLB", "OLB"]),
  spot("MLB", 1, 4, ["LB"], ["MLB", "ILB"]),
  spot("SLB", 1, 7, ["LB", "DB"], ["SLB", "OLB"]),
  spot("CB1", 0, 1, ["DB"], ["CB"], "CB"),
  spot("FS", 2, 3, ["DB"], ["FS", "S"]),
  spot("SS", 2, 6, ["DB"], ["SS", "S"]),
  spot("CB2", 0, 8, ["DB"], ["CB"], "CB"),
];

export type OnField<P> = { player: P; spot: FormationSpot };

/**
 * Eleven at their spots for one unit, and everyone else in the team's strip.
 * Starters are placed first (a starter's own label claims its spot: a "C" at
 * center, an "FS" at free safety), then spots a starter can flex into (a
 * second tight end at the slot, a fourth backer at end); empty spots after
 * that take the unit's other players in roster order. The strip: the unit's
 * players not on the field, then kickers and returners, then everyone else.
 */
export function formation<P extends Positioned>(players: readonly P[], unit: "offense" | "defense"): { field: OnField<P>[]; strip: Placed<P>[] } {
  const spots = unit === "offense" ? OFFENSE_SPOTS : DEFENSE_SPOTS;
  const roles = players.map((p) => footballRoles(p.position));
  const inUnit = players.map((_, i) => roleIn(roles[i], unit));
  const taken = new Map<FormationSpot, number>();
  const used = new Set<number>();
  const depth = Math.max(...spots.map((s) => s.fits.length));
  const labels = Math.max(...spots.map((s) => s.exact.length));
  const fill = (pool: number[]) => {
    for (let rank = 0; rank < depth; rank++) {
      // At a spot's own group, players whose label belongs there go first, the closest label first (an "FS" at free
      // safety before a plain "S"); then anyone of the group. Flexing into another group's spot takes anyone.
      const passes: (number | null)[] = rank === 0 ? [...Array.from({ length: labels }, (_, k) => k), null] : [null];
      for (const pass of passes) {
        for (const s of spots) {
          const group = s.fits[rank];
          if (!group || taken.has(s) || (pass !== null && !s.exact[pass])) continue;
          const at = pool.find((i) => !used.has(i) && inUnit[i]?.group === group && (pass === null || inUnit[i]!.label === s.exact[pass]));
          if (at === undefined) continue;
          taken.set(s, at);
          used.add(at);
        }
      }
    }
  };
  const all = players.map((_, i) => i).filter((i) => inUnit[i]);
  fill(all.filter((i) => players[i].starter));
  fill(all.filter((i) => !players[i].starter));
  const field = spots.filter((s) => taken.has(s)).map((s) => ({ player: players[taken.get(s)!], spot: s }));

  const label = (i: number) => (inUnit[i] ?? roles[i].find((r) => r.unit === "special") ?? roles[i][0])?.label ?? players[i].position.trim();
  const rest = players.map((_, i) => i).filter((i) => !used.has(i));
  const unitRest = rest.filter((i) => inUnit[i]);
  const ordered = [
    ...unitRest.filter((i) => players[i].starter),
    ...unitRest.filter((i) => !players[i].starter),
    ...rest.filter((i) => !inUnit[i] && roles[i].some((r) => r.unit === "special")),
    ...rest.filter((i) => !inUnit[i] && !roles[i].some((r) => r.unit === "special")),
  ];
  return { field, strip: ordered.map((i) => ({ player: players[i], label: label(i), group: (inUnit[i] ?? roles[i][0])?.group ?? null })) };
}

/**
 * Where an open formation spot goes (Jed, Dec 3): into the empty spots beside
 * it, up to three columns, nearest first, the left on a tie. [lo, hi] are the
 * first and last columns; lo === hi means no neighbour was empty (the line),
 * and the board widens the spot's column instead.
 */
export function openSpan(col: number, taken: ReadonlySet<number>, columns = FORMATION_COLUMNS): [number, number] {
  let lo = col;
  let hi = col;
  while (hi - lo < 2) {
    const right = hi + 1 <= columns && !taken.has(hi + 1);
    const left = lo - 1 >= 1 && !taken.has(lo - 1);
    if (left && (!right || col - lo <= hi - col)) lo--;
    else if (right) hi++;
    else break;
  }
  return [lo, hi];
}
