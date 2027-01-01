import type { Mention } from "./mentions";
import type { Word } from "./words";

// =============================================================================
// Every stat the board can show, what its column is called, and how it's said
// out loud, sport by sport. One stat has one name here ("rush.yds", "pts"),
// whichever board draws it, so a leader, a tile and an uploaded board's own
// "PPG" are the same stat (Jed, Jan 1: voice grays both).
// =============================================================================

export type Form = "avg" | "total" | "rate" | "pair";

/** The stats with a table of their own in a sport that has several. */
const GROUPS: [RegExp, string][] = [
  [/^(C-A|C\/A|CMP|COMP|CMP-ATT|COMP-ATT|C\/ATT|RTG|QBR)$/, "pass"],
  [/^(CAR|CARRIES|YPC)$/, "rush"],
  [/^(REC|RECEPTIONS|CATCHES|YPR)$/, "rec"],
  [/^(TKL|TACKLES|TFL|SCK|SACKS|PBU|FF|SOLO)$/, "def"],
  [/^(FG|FGM|PAT|XP)$/, "kick"],
  [/^(PUNTS|IN20)$/, "punt"],
];
const BASEBALL: [RegExp, string][] = [
  [/^(ERA|IP|WHIP|BB\/K|BAA)$/, "pitch"],
  [/^(AVG|BA|RBI|AB|OBP|HR)$/, "bat"],
];

/** Which table a set of columns is: football's four kinds of yards are told apart by the columns beside them. */
export function groupOf(labels: readonly string[], sport: string): string | null {
  const groups = sport === "football" ? GROUPS : sport === "baseball" || sport === "softball" ? BASEBALL : [];
  for (const [pattern, group] of groups) if (labels.some((label) => pattern.test(label.toUpperCase().trim()))) return group;
  return null;
}

/** A label's own words for its table: "RUSH YDS". */
const PREFIX: [RegExp, string][] = [
  [/^(PASS(ING)?|THROWING)\s+/, "pass"],
  [/^(RUSH(ING)?|RU)\s+(?=\S)/, "rush"],
  [/^(REC(EIVING)?)\s+(?=\S)/, "rec"],
  [/^(PITCH(ING)?)\s+/, "pitch"],
  [/^(BAT(TING)?|HITTING)\s+/, "bat"],
];

const FOOTBALL: Record<string, Record<string, string>> = {
  pass: { "C-A": "ca", "C/A": "ca", "CMP-ATT": "ca", "COMP-ATT": "ca", "C/ATT": "ca", YDS: "yds", YARDS: "yds", TD: "td", TDS: "td", INT: "int", INTS: "int" },
  rush: {
    CAR: "car",
    CARRIES: "car",
    ATT: "car",
    YDS: "yds",
    YARDS: "yds",
    TD: "td",
    TDS: "td",
    AVG: "avg",
    YPC: "avg",
    "Y/C": "avg",
    LONG: "long",
    LNG: "long",
    LG: "long",
  },
  rec: {
    REC: "rec",
    CATCHES: "rec",
    RECEPTIONS: "rec",
    YDS: "yds",
    YARDS: "yds",
    TD: "td",
    TDS: "td",
    AVG: "avg",
    YPR: "avg",
    "Y/R": "avg",
    LONG: "long",
    LNG: "long",
    LG: "long",
  },
  def: {
    TKL: "tkl",
    TACKLES: "tkl",
    TOT: "tkl",
    TT: "tkl",
    TFL: "tfl",
    SCK: "sck",
    SACKS: "sck",
    SACK: "sck",
    SK: "sck",
    INT: "int",
    INTS: "int",
    PBU: "pbu",
    PD: "pbu",
    FF: "ff",
  },
  kick: { FG: "fg", "FGM-FGA": "fg", "FG-FGA": "fg", LNG: "long", LONG: "long", PTS: "pts", POINTS: "pts" },
  punt: { AVG: "avg", LNG: "long", LONG: "long", PUNTS: "punts" },
};
const same = (to: string, ...labels: string[]) => Object.fromEntries(labels.map((label) => [label, to]));
const LABELS: Record<string, Record<string, string>> = {
  basketball: {
    ...same("pts", "PTS", "PPG", "POINTS", "TP", "PTS/G"),
    ...same("reb", "REB", "RPG", "TRB", "REBOUNDS", "REB/G"),
    ...same("ast", "AST", "APG", "ASSISTS", "A", "AST/G"),
    ...same("stl", "STL", "SPG", "ST", "STEALS", "STL/G"),
    ...same("blk", "BLK", "BPG", "BS", "BLOCKS", "BLK/G"),
    ...same("fgp", "FG%"),
    ...same("tpp", "3P%", "3PT%", "3FG%", "3PFG%"),
    ...same("ftp", "FT%"),
    ...same("threes", "3PM", "3FGM", "3PTM", "3FG", "3PT", "3P"),
  },
  volleyball: {
    ...same("kills", "K", "KILLS", "K/M", "KPM"),
    ...same("digs", "D", "DIG", "DIGS", "D/M"),
    ...same("blk", "BLK", "BLKS", "BLOCKS", "TB", "B/M"),
    ...same("aces", "SA", "ACE", "ACES", "SA/M"),
    ...same("ast", "AST", "ASSISTS", "A", "A/M"),
    ...same("hit", "HIT%", "PCT", "HITTING%"),
    ...same("kills.set", "K/S", "KPS"),
    ...same("digs.set", "D/S", "DPS"),
    ...same("blk.set", "B/S", "BPS"),
    ...same("ast.set", "A/S", "APS"),
    ...same("rcv", "RCV"),
  },
  ice_hockey: {
    ...same("goals", "G", "GOALS"),
    ...same("ast", "A", "AST", "ASSISTS"),
    ...same("pts", "PTS", "P", "POINTS"),
    ...same("pm", "+/-", "PM"),
    ...same("sog", "SOG", "S", "SHOTS"),
    ...same("pim", "PIM"),
    ...same("gaa", "GAA"),
    ...same("svp", "SV%", "SVP", "SAVE%", "SV PCT"),
    ...same("wins", "W", "WINS"),
    ...same("so", "SO", "SHUTOUTS"),
    ...same("saves", "SAVES", "SV", "SVS"),
    ...same("wl", "W-L-T", "W-L", "RECORD"),
  },
};
// The sports that count goals, assists and saves, as hockey does.
LABELS.soccer = LABELS.lacrosse = LABELS.water_polo = LABELS.ice_hockey;
const BAT = {
  ...same("bat.avg", "AVG", "BA"),
  ...same("bat.hr", "HR"),
  ...same("bat.rbi", "RBI", "RBIS"),
  ...same("bat.ab", "AB"),
  ...same("bat.h", "H", "HITS"),
  ...same("bat.r", "R", "RUNS"),
  ...same("bat.sb", "SB"),
  ...same("bat.obp", "OBP"),
};
const PITCH = {
  ...same("pitch.era", "ERA"),
  ...same("pitch.ip", "IP"),
  ...same("pitch.k", "K", "SO"),
  ...same("pitch.wl", "W-L"),
  ...same("pitch.h", "H"),
  ...same("pitch.bb", "BB"),
  ...same("pitch.whip", "WHIP"),
};

const RATES = new Set(["fgp", "tpp", "ftp", "hit", "gaa", "svp", "bat.avg", "bat.obp", "pitch.era", "pitch.whip", "rush.avg", "rec.avg", "punt.avg"]);
const PAIRS = new Set(["pass.ca", "kick.fg", "pitch.wl", "wl"]);
const AVERAGED = new Set(["basketball", "volleyball"]);
/** A label that says it's an average: "PPG", "K/M". */
const PER_GAME = /^(PPG|RPG|APG|SPG|BPG|KPM)$|\/(G|M)$/;

/** The one name of the stat a column shows, or null when it's one nobody says ("GP"). */
export function conceptOf(label: string, sport: string, group: string | null): string | null {
  let key = label.toUpperCase().trim().replace(/\s+/g, " ").replace(/[.:]$/, "");
  let table = group;
  for (const [pattern, named] of PREFIX)
    if (pattern.test(key)) {
      key = key.replace(pattern, "");
      table = named;
    }
  if (sport === "football") {
    const own = table ?? groupOf([key], sport);
    const name = own && FOOTBALL[own]?.[key];
    return name ? `${own}.${name}` : null;
  }
  if (sport === "baseball" || sport === "softball") {
    const own = table ?? groupOf([key], sport) ?? (key === "W-L" ? "pitch" : null);
    return (own === "pitch" ? PITCH[key as keyof typeof PITCH] : own === "bat" || key === "SB" ? BAT[key as keyof typeof BAT] : null) ?? null;
  }
  return LABELS[sport]?.[key] ?? null;
}

/** What kind of number it is. `averages`: the table has a Totals row, so its Season row is per game. */
export function formOf(concept: string, label: string, value: string, sport: string, averages: boolean): Form {
  if (RATES.has(concept) || concept.endsWith(".set")) return "rate";
  if (PAIRS.has(concept)) return "pair";
  if (averages || PER_GAME.test(label.toUpperCase().trim())) return "avg";
  // A whole-number stat printed with a decimal is an average ("PTS 18.4"). Blocks and sacks come in halves.
  return AVERAGED.has(sport) && /\.\d/.test(value) ? "avg" : "total";
}

// -----------------------------------------------------------------------------
// How each is said. "@" is the number, "#" any other; small words are left out
// first (spoken()), so "over 1,200 yards on the ground" is "@ yards on ground".
// -----------------------------------------------------------------------------

type Spoken = { concept: string; say: RegExp };
const says = (concept: string, say: string): Spoken => ({ concept, say: new RegExp(`(?:^| )(?:${say})(?= |$)`) });

const SPOKEN: Record<string, Spoken[]> = {
  basketball: [
    says("pts", "@ (points?|pts)"),
    says("reb", "@ (rebounds?|boards?)"),
    says("ast", "@ (assists?|dimes)"),
    says("stl", "@ steals?"),
    says("blk", "@ (blocks?|blocked shots?)"),
    says("fgp", "@ percent (from (field|floor)|fieldgoal)|@ percent shooter from (field|floor)"),
    says("tpp", "@ percent (from3|from threes|threes|from (long )?range|from beyond \\w+)|@ percent (shooter )?(from3|threes)"),
    says("ftp", "@ percent (freethrow|from (freethrow|line|stripe)|at (freethrow|line|stripe)|on freethrow|shooter (at|from) (freethrow|line|stripe))"),
    says("threes", "@ threes"),
  ],
  football: [
    says(
      "pass.yds",
      "@ (passing yards|yards passing|yards (through|in) air)|(thrown|threw|throwing|throws|passed|passing) for @( yards)?|# of # for @ yards|@ yards and # (touchdown passes|passing touchdowns)",
    ),
    says(
      "rush.yds",
      "@ (rushing yards|yards rushing|yards on ground|ground yards)|(ran|run|runs|rushed|rushing|running) for @( yards)?|# (carries|rushes) for @( yards)?|@ yards on # carries",
    ),
    says("rec.yds", "@ (receiving yards|yards receiving)|# (catches|receptions|grabs) for @( yards)?|@ yards on # (catches|receptions)"),
    says("yds", "@ yards"),
    says(
      "pass.td",
      "@ (touchdown passes|passing touchdowns|touchdowns through air|touchdown tosses)|(thrown|threw|throws|throwing)( for)? @ touchdowns?|@ touchdowns? (passes )?(and|to|against|with) # (interceptions|picks)",
    ),
    says("rush.td", "@ (rushing touchdowns?|touchdown runs?|touchdowns? (on ground|rushing))|(ran|run|rushed) for @ touchdowns?"),
    says("rec.td", "@ (touchdown (catches|receptions|grabs)|receiving touchdowns?|touchdowns? receiving)|caught @ touchdowns?( passes)?"),
    says("td", "@ touchdowns?"),
    says("int", "@ (interceptions?|picks?)|(intercepted|picked off) @( passes)?"),
    says("rush.avg", "@( yards)?( per)? (carry|rush|attempt|tote)"),
    says("rec.avg", "@( yards)?( per)? (catch|reception|grab)"),
    says("rush.car", "@ (carries|rushes|rushing attempts)|carried( it| ball)? @ times"),
    says("rec.rec", "@ (catches|receptions|grabs|balls caught)|caught @ (passes|balls)"),
    says("long", "long of @|longest (of|is|was|run of|catch of) @"),
    says("def.tkl", "@( combined)? tackles?"),
    says("def.tfl", "@ tfl"),
    says("def.sck", "@ sacks?"),
    says("def.pbu", "@ (pass breakups?|breakups?|passes (broken up|defended|knocked down)|pass deflections?)"),
    says("def.ff", "@ forcedfumbles"),
    says("kick.pts", "@ points?"),
    says("punt.avg", "@( yards)?( per)? punt"),
    says("punt.punts", "@ punts"),
  ],
  baseball: [
    says("bat.avg", "(batting|hitting|hits|bats)( average( of)?)? @|@ hitter|batting average (of |is |at |sits at )?@|@ batting average|@ average"),
    says("bat.hr", "@ homers"),
    says("bat.rbi", "@ rbi|(driven|drove) in @( runs)?|@ (driven|knocked) in|@ runs (driven|knocked) in|knocked in @( runs)?"),
    says("bat.sb", "@ (steals|bags)|stolen @( bases)?|swiped @( bags| bases)?"),
    says("bat.r", "@ runs( scored)?|scored @ (times|runs)"),
    says("bat.h", "@ (base )?hits"),
    says("pitch.h", "@ hits( allowed)?|(allowed|given up|scattered) @ hits"),
    says("bat.ab", "@ at bats"),
    says("bat.obp", "onbase( percentage)?( of| is| at)? @|@ onbase( percentage)?|(getting|reaching|reaches|gets) onbase( at)? @"),
    says("pitch.era", "era( is| of| at| sits at| down to)?( microscopic| tiny| sparkling| minuscule)? @|@ era"),
    says("pitch.whip", "(whip|width)( is| of| at)? @|@ whip"),
    says("pitch.ip", "@ innings( of work| pitched)?|(thrown|pitched|worked|threw) @ innings"),
    says("pitch.k", "@ strikeouts|@ punchouts|@ ks|(struck out|fanned|punched out) @( batters| hitters)?"),
    says("pitch.bb", "@ walks|walked @( batters| hitters)?"),
  ],
  volleyball: [
    says("kills", "@ kills?"),
    says("digs", "@ digs?"),
    says("blk", "@ blocks?"),
    says("aces", "@ (service )?aces?"),
    says("ast", "@ assists?"),
    says("hit", "(hitting|hits|swinging)( percentage( of)?)? @|hitting percentage( of| is| at)? @|@ hitting percentage"),
  ],
  ice_hockey: [
    says("goals", "@ goals?|scored @ (times|goals)"),
    says("ast", "@ (assists?|helpers?)"),
    says("pts", "@ points?"),
    says("pm", "plus @|minus @"),
    says("sog", "@ shots?"),
    says("pim", "@ pim|@ minutes in (box|penalties)"),
    says("gaa", "goalsagainst( average)?( of| is| at)? @|@ goalsagainst( average)?"),
    says("svp", "save percentage( of| is| at| sits at)? @|@ save percentage|(stopping|stops|stopped|saving|saves|saved) @ percent|@ percent of( shots)"),
    says("wins", "@ wins|won @ games"),
    says("so", "@ shutouts"),
    says("saves", "@ saves"),
  ],
};
SPOKEN.softball = SPOKEN.baseball;
SPOKEN.soccer = SPOKEN.lacrosse = SPOKEN.water_polo = SPOKEN.ice_hockey;

/** "yards" alone could be three stats: the ones it may be. */
const COULD_BE: Record<string, string[]> = {
  yds: ["pass.yds", "rush.yds", "rec.yds"],
  td: ["pass.td", "rush.td", "rec.td"],
  int: ["pass.int", "def.int"],
  long: ["rush.long", "rec.long", "kick.long", "punt.long"],
};

/** A number said with no stat named is the sport's first one: "averaging 18 a game", "had 22 last game". */
export const USUAL: Record<string, string> = { basketball: "pts" };

const SMALL = new Set(
  "just only about around roughly over than more least almost nearly under a an the now his her their also total some well career season better up mere whopping impressive team high".split(
    " ",
  ),
);

/** A part of a sentence as the patterns read it, with one number as "@". */
function spoken(words: readonly Word[], mentions: readonly Mention[], from: number, to: number, self: Mention): string {
  const out: string[] = [];
  for (let i = from; i <= to; i++) {
    const mention = mentions.find((m) => i >= m.from && i <= m.to);
    if (mention) {
      // A streak keeps its own words out; a record, "10 of 12" and "3 12" are one number.
      if (i === mention.from) out.push(mention === self ? "@" : mention.kind === "of" ? "# of #" : "#");
      continue;
    }
    const { text } = words[i];
    if (text === "up" || !SMALL.has(text)) out.push(text);
  }
  return out.join(" ");
}

/** Which stats a number in a sentence may be: every one a pattern names, most exact first. Empty when it names none. */
export function conceptsSaid(
  words: readonly Word[],
  mentions: readonly Mention[],
  from: number,
  to: number,
  self: Mention,
  sport: string,
): { concepts: string[]; exact: boolean } {
  // "He leads the Cougars in assists too, 3.1 a game": the stat first, then its number.
  const said = spoken(words, mentions, from, to, self).replace(
    /\bin (points|rebounds|boards|assists|steals|blocks|kills|digs|aces|goals|homers|rbi|hits|strikeouts|tackles|sacks|interceptions|threes)( too| with| at| also)? @(?! (points?|rebounds?|assists?|yards|goals?|kills?|digs?|blocks?|hits|homers|rbi)\b)/,
    "@ $1",
  );
  const found = (SPOKEN[sport] ?? []).filter((row) => row.say.test(said)).map((row) => row.concept);
  const exact = found.filter((concept) => !(concept in COULD_BE));
  // "942 rushing yards" is also "942 ... yards": the named kind wins.
  if (exact.length) return { concepts: exact, exact: exact.length === 1 };
  return { concepts: found.flatMap((concept) => COULD_BE[concept]), exact: false };
}
