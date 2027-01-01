import type { Word } from "./words";

// =============================================================================
// The numbers in a sentence, and what kind of number each one is: a count
// ("18 points"), a streak ("fifth straight", "9 straight games", "11-game hit
// streak"), a record ("8 and 0"), "10 of 12", or one that is never a stat (a
// score, the clock, a down, a jersey: Jed, Jan 1, "when in doubt, leave it
// alone"). Used the same way for what was said and for what's on the board.
// =============================================================================

export type Mention = {
  /** Its words' places in the sentence, both ends included. */
  from: number;
  to: number;
  kind: "count" | "ordinal" | "streak" | "record" | "of" | "junk";
  value: number;
  /** A record or "10 of 12": every number in it. */
  parts?: number[];
  /** The digits in a row, for ".312" said as "3 12". */
  digits: string;
  /** "almost 19", "over 1,200", "about 18". */
  near: "over" | "under" | "about" | null;
  /** "20 or more", "20+". */
  plus: boolean;
  percent: boolean;
  /** What is counted: "points", "homers" (UNITS), or null. */
  unit: string | null;
};

/** Every way a counted thing is said, as the one name it goes by here. */
const UNIT_WORDS: Record<string, string> = {};
const units: Record<string, string> = {
  points: "point points pts",
  rebounds: "rebound rebounds board boards",
  assists: "assist assists dimes helpers",
  steals: "steal steals bags",
  blocks: "block blocks blocked",
  threes: "threes",
  freethrow: "freethrow",
  fieldgoal: "fieldgoal",
  yards: "yard yards",
  touchdowns: "touchdown touchdowns td tds",
  interceptions: "interception interceptions pick picks",
  catches: "catch catches reception receptions grabs",
  carries: "carry carries",
  tackles: "tackle tackles",
  tfl: "tfl",
  sacks: "sack sacks",
  forcedfumbles: "forcedfumbles",
  breakups: "breakup breakups",
  hits: "hit hits",
  homers: "homers",
  rbi: "rbi",
  runs: "run runs",
  strikeouts: "strikeout strikeouts punchout punchouts ks",
  walks: "walk walks",
  innings: "inning innings",
  shutouts: "shutout shutouts",
  kills: "kill kills",
  digs: "dig digs",
  aces: "ace aces",
  goals: "goal goals",
  saves: "save saves",
  shots: "shot shots",
  pim: "pim",
  wins: "win wins victory victories",
  losses: "loss losses defeat defeats",
  doubledouble: "doubledouble",
  tripledouble: "tripledouble",
  hattrick: "hattrick",
  games: "game games match matches contest contests meeting meetings start starts outing outings time times",
  sets: "set sets",
  // Counted in a streak, and never the same thing as winning one.
  other:
    "possession possessions drive drives miss misses missed incompletion incompletions serve serves faceoffs faceoff penalty penalties attempt attempts completion completions trip trips play plays shift shifts stop stops pitch pitches batter batters ball balls strike strikes out outs timeout timeouts turnover turnovers snap snaps foul fouls minute minutes second seconds weeks week days day years year dot draws opponents opponent shooters",
};
for (const [name, words] of Object.entries(units)) for (const word of words.split(" ")) UNIT_WORDS[word] = name;
export const unitOf = (text: string): string | null => UNIT_WORDS[text] ?? null;

/** Words that may stand between a number and what it counts: "942 rushing yards", "9 more kills", "24 touchdown passes". */
const BETWEEN = new Set(
  "more total career season rushing passing receiving combined solo straight big quick team league home road varsity school pass extra whole full made defensive offensive touchdown individual consecutive extra base different".split(
    " ",
  ),
);

const OVER = new Set(["over", "above", "past", "topped"]);
const UNDER = new Set(["almost", "nearly", "under"]);
const ABOUT = new Set(["about", "around", "roughly", "approximately"]);

const text = (words: readonly Word[], i: number) => words[i]?.text ?? "";
const isNum = (words: readonly Word[], i: number) => words[i] !== undefined && words[i].num !== null;

/** What's counted after place `i`: the unit, and where its word is. */
function unitAfter(words: readonly Word[], i: number): { unit: string; at: number } | null {
  for (let at = i; at < Math.min(words.length, i + 4); at++) {
    const word = words[at];
    if (word.num !== null || word.record) return null;
    const unit = unitOf(word.text);
    // "touchdown passes": the touchdown is the thing counted.
    if (unit) return { unit, at };
    if (!BETWEEN.has(word.text)) return null;
  }
  return null;
}

export function readMentions(words: readonly Word[]): Mention[] {
  const out: Mention[] = [];
  let i = 0;
  while (i < words.length) {
    const made = words[i].record ? typed(words, i) : isNum(words, i) ? read(words, i) : null;
    if (!made) {
      i += 1;
      continue;
    }
    out.push(made);
    i = made.to + 1;
  }
  return out;
}

const base = (words: readonly Word[], from: number, to: number): Mention => ({
  from,
  to,
  kind: "count",
  value: words[from].num ?? 0,
  digits: words
    .slice(from, to + 1)
    .map((w) => w.digits)
    .join(""),
  near: null,
  plus: false,
  percent: false,
  unit: null,
});

/** "8-0" as typed: a record, whatever it turns out to be the record of. */
const typed = (words: readonly Word[], i: number): Mention => ({ ...base(words, i, i), kind: "record", value: words[i].record![0], parts: words[i].record });

const ZERO = /^(o|oh|nothing|nil|zip|n)$/;

function read(words: readonly Word[], i: number): Mention {
  const before = text(words, i - 1);
  const before2 = text(words, i - 2);
  const next = text(words, i + 1);

  // "number 18", "jersey number 23", "kill number 9", "no 4".
  if (/^(number|jersey|no|numbers)$/.test(before)) return { ...base(words, i, i), kind: "junk" };
  // "over his last 5 games": how many games, never a stat (marks.ts reads it).
  // Not "leans off first, 12 steals": that's a base.
  const bag = before === "first" && /^(off|on|at|to|around|from|over)$/.test(before2);
  if (/^(last|past|previous|final|next|first)$/.test(before) && !bag) return { ...base(words, i, i), kind: "junk" };

  // Downs: "3rd and 8", "1st and 10", "4th and goal".
  if (words[i].ordinal && next === "and" && (isNum(words, i + 2) || /^(goal|long|short|inches)$/.test(text(words, i + 2)))) {
    return { ...base(words, i, isNum(words, i + 2) ? i + 2 : i), kind: "junk" };
  }
  if (words[i].ordinal) {
    const streak = streakAt(words, i, i);
    if (streak) return streak;
    const unit = unitAfter(words, i + 1);
    // "1st of 2 meetings".
    if (next === "of" && isNum(words, i + 2))
      return { ...base(words, i, i + 2), kind: "of", parts: [words[i].num!, words[i + 2].num!], unit: unitAfter(words, i + 3)?.unit ?? null };
    return { ...base(words, i, i), kind: "ordinal", unit: unit?.unit ?? null };
  }

  // Every number in a row: "3 12", "3 0 5", "2 10".
  let to = i;
  while (isNum(words, to + 1) && !words[to + 1].ordinal && Number.isInteger(words[to].num!) && Number.isInteger(words[to + 1].num!) && to - i < 2) to += 1;

  // Records: "8 and 0", "8 and o", "8 n o", "7 0 and 1", "5 and 1".
  const record = recordAt(words, i);
  if (record) return record;
  // "18 to 12": a score. "10 of 12", "10 for 12".
  if (to === i && /^(to|of|for)$/.test(next) && isNum(words, i + 2) && !words[i + 2].ordinal) {
    // Kept with both its numbers: "won the first meeting 64 to 61" is a storyline's score.
    if (next === "to") return { ...base(words, i, i + 2), kind: "junk", parts: [words[i].num!, words[i + 2].num!] };
    let end = i + 2;
    while (isNum(words, end + 1) && end - i < 4) end += 1;
    const tried = Number(
      words
        .slice(i + 2, end + 1)
        .map((w) => w.digits)
        .join(""),
    );
    return { ...base(words, i, end), kind: "of", parts: [words[i].num!, tried], unit: unitAfter(words, end + 1)?.unit ?? null };
  }
  if (to === i && next === "out" && text(words, i + 2) === "of" && isNum(words, i + 3)) {
    return { ...base(words, i, i + 3), kind: "of", parts: [words[i].num!, words[i + 3].num!] };
  }

  if (to === i) {
    const streak = streakAt(words, i, i);
    if (streak) return streak;
  }

  const made = base(words, i, to);
  const sums = before === "than" && (before2 === "more" || before2 === "better") ? "over" : before === "least" ? "over" : null;
  made.near =
    sums ?? (OVER.has(before) ? "over" : UNDER.has(before) ? "under" : ABOUT.has(before) ? "about" : before === "to" && before2 === "close" ? "under" : null);
  // "8 strikeouts over 6 innings": in six, not more than six.
  if (before === "over" && unitOf(before2) && unitOf(text(words, to + 1)) !== unitOf(before2)) made.near = null;
  made.percent = text(words, to + 1) === "percent";
  const after = to + 1 + (made.percent ? 1 : 0);
  if (/^(plus|or)$/.test(text(words, after)) && (text(words, after) === "plus" || /^(more|better)$/.test(text(words, after + 1)))) made.plus = true;
  const unit = unitAfter(words, after + (made.plus ? (text(words, after) === "plus" ? 1 : 2) : 0));
  made.unit = unit?.unit ?? null;
  if (junk(words, i, to, unit)) made.kind = "junk";
  return made;
}

/** Scores, leads, clocks, field position: never a stat (Jed, Jan 1). */
function junk(words: readonly Word[], from: number, to: number, unit: { unit: string; at: number } | null): boolean {
  const before = text(words, from - 1);
  const before2 = text(words, from - 2);
  const next = text(words, to + 1);
  const next2 = text(words, to + 2);
  // "gives up 3.9", "pulls down 6", "puts up 30". A lead is a whole number of points.
  const lifted =
    /^(give|gives|giving|gave|given|put|puts|putting|pull|pulls|pulling|pulled|haul|hauls|hauling|hauled|bring|brings|bringing|throw|throws|racks|racking|piling)$/.test(
      before2,
    );
  const whole = to > from || (Number.isInteger(words[from].num!) && words[from].num! < 100);
  if (/^(up|down|trailing|trail|trails|ahead|behind|tied|by)$/.test(before) && !lifted && whole) return true;
  // "with one hand", "one more time": not a count of anything.
  if (from === to && words[from].num === 1 && !unit && next !== "percent") return true;
  if (/^(up|down|ahead|lead|trail|win|won|lost|lose|tied|lead it|deficit)$/.test(before2) && /^(by|of|at)$/.test(before)) return true;
  if (/^(seconds?|minutes?|left|remaining|ticks)$/.test(next)) return true;
  if (next === "on" && (/^(shot|clock)$/.test(next2) || /^(shot|play|clock|scoreboard)$/.test(text(words, to + 3)))) return true;
  if (/^(to|left)$/.test(next) && /^(go|play)$/.test(next2)) return true;
  if (
    unit &&
    /^(lead|advantage|deficit|cushion|run|play|line|line.|fieldgoal|penalty|attempt|try|punt|return|gain|pass|strike|bomb)$/.test(text(words, unit.at + 1))
  )
    return true;
  if (/^(mile|miles|mph|feet|foot|inches|pounds|pitch|pitches|hour|hours)$/.test(next)) return true;
  // "at the 48", "from his own 24".
  if (!unit && /^(the|own|midfield)$/.test(before) && /^(at|to|from|inside|near|past|across|his|their|her|of|on)$/.test(before2)) return true;
  // "a gain of 6", "a pickup of 8".
  if (before === "of" && /^(gain|loss|pickup|run|carry|catch|pass|lead|margin)$/.test(before2)) return true;
  return false;
}

function recordAt(words: readonly Word[], i: number): Mention | null {
  const parts = [words[i].num!];
  if (!Number.isInteger(parts[0]) || parts[0] > 99) return null;
  let at = i + 1;
  let joined = false;
  while (at < words.length && parts.length < 3) {
    const word = words[at];
    if (word.num !== null && !word.ordinal && Number.isInteger(word.num) && word.num <= 99 && (joined || parts.length === 1)) {
      // "7 0 and 1": a second number right after the first only when a third follows with "and".
      if (!joined && !(text(words, at + 1) === "and" && (isNum(words, at + 2) || ZERO.test(text(words, at + 2))))) break;
      parts.push(word.num);
      at += 1;
      joined = false;
      continue;
    }
    if ((word.text === "and" || word.text === "n") && !joined) {
      joined = true;
      at += 1;
      continue;
    }
    if (ZERO.test(word.text) && word.text !== "n") {
      parts.push(0);
      at += 1;
      joined = false;
      continue;
    }
    break;
  }
  if (joined) at -= 1;
  if (parts.length < 2) return null;
  const end = at - 1;
  // "18 and 9 rebounds", "5 and 1 half": the last number counts something of its own. "3 12 and 6 home runs" too.
  const unit = unitAfter(words, end + 1);
  if (unit && unit.unit !== "games" && parts.length === 2) return null;
  if (text(words, end + 1) === "percent") return null;
  return { ...base(words, i, end), kind: "record", parts };
}

/** "5 straight", "5th straight game", "5 straight wins", "11 game hitting streak", "7 wins straight" ("in a row"). */
function streakAt(words: readonly Word[], i: number, to: number): Mention | null {
  // Deepgram sometimes drops the "th": "his 8 straight double double".
  for (let at = to + 1; at <= Math.min(words.length - 1, to + 4); at++) {
    const word = words[at];
    if (word.num !== null || word.record) return null;
    if (word.text === "straight") {
      const between = words
        .slice(to + 1, at)
        .map((w) => unitOf(w.text))
        .find(Boolean);
      const after = unitAfter(words, at + 1);
      return { ...base(words, i, at), kind: "streak", unit: between && between !== "games" ? between : (after?.unit ?? between ?? null) };
    }
    if (/^(streak|streaks)$/.test(word.text)) {
      const between = words
        .slice(to + 1, at)
        .map((w) => (w.text === "hitting" ? "hits" : unitOf(w.text)))
        .find((unit) => unit && unit !== "games");
      return { ...base(words, i, at), kind: "streak", unit: between ?? null };
    }
    if (!unitOf(word.text) && !/^(game|hitting|winning|losing|point|scoring|unbeaten|match)$/.test(word.text)) return null;
  }
  return null;
}
