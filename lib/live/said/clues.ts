import { readMarks, type Marks } from "./marks";
import { readMentions, unitOf, type Mention } from "./mentions";
import { meansNumber } from "./values";
import { readWords, type Word } from "./words";

// =============================================================================
// A storyline's or a fact's main facts, read from its own wording, and whether
// a sentence says them (Jed, Jan 1): all its numbers, and the words that make
// it that fact ("straight", "won", "at home", "league"), in any order. Works
// the same on the ones StatCast writes and the ones announcers type. One with
// no clear main fact ("Carter can't be stopped lately") is left to clicks.
// =============================================================================

export type Clues = {
  numbers: Mention[];
  /** "in her last 3 matches". */
  lastN: number | null;
  /** The words that make it this fact, by what they mean. */
  needs: string[];
  /** Its other telling words, and how many of them must be said. */
  words: string[];
  least: number;
  date: { month: string; day: number } | null;
  /** Said with nothing else, its number could be tonight's: it needs season wording. */
  bare: boolean;
  /** Its one number is a stat's ("Bell leads the Wolves at 16.9 points"): said as the stat, it's said (Jed, Jan 1). */
  stat: { value: string; unit: string | null } | null;
};

const MEANS: Record<string, string> = {};
const meanings: Record<string, string> = {
  win: "win wins won winner winners winning victory victories",
  loss: "lost loss losses losing lose dropped defeat defeats",
  streak: "straight streak",
  unbeaten: "unbeaten perfect",
  home: "home thisbuilding",
  road: "road away",
  league: "league conference",
  lead: "lead leads led leading leader most best tops top",
  need: "need needs needing short shy from",
  high: "high",
  record: "record mark",
  series: "series",
  meeting: "meeting meetings rematch met",
  tied: "tied even",
  split: "split",
  powerplay: "powerplay",
  doubledouble: "doubledouble",
  tripledouble: "tripledouble",
  hattrick: "hattrick",
  score: "scored scores score scoring",
  beat: "beat beats beaten",
  deep: "deep homered",
  starter: "starter starters",
  fan: "struck fanned",
  held: "held holding",
};
for (const [meaning, words] of Object.entries(meanings)) for (const word of words.split(" ")) MEANS[word] = meaning;

/** The counted things a sport has: "runs a power play" isn't baseball's runs. */
const COUNTED: Record<string, string> = {
  basketball: "points rebounds assists steals blocks threes freethrow fieldgoal",
  football: "points yards touchdowns interceptions catches carries tackles tfl sacks forcedfumbles breakups fieldgoal",
  baseball: "hits homers rbi runs strikeouts walks innings shutouts steals",
  volleyball: "kills digs blocks aces assists",
  ice_hockey: "goals assists points saves shots pim shutouts",
};
COUNTED.softball = COUNTED.baseball;
COUNTED.soccer = COUNTED.lacrosse = COUNTED.water_polo = COUNTED.ice_hockey;
/** Counted in any sport that has them: "three double-doubles in four games." */
const FEATS = new Set(["doubledouble", "tripledouble", "hattrick"]);
const counted = (sport: string) => new Set((COUNTED[sport] ?? "").split(" "));

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const monthOf = (text: string) => {
  const found = MONTHS.find((month) => text.startsWith(month));
  return found && /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)$/.test(text)
    ? found
    : null;
};

/** Words that say nothing by themselves, and praise nobody can check. */
const EMPTY = new Set(
  `a an the and or but of in on at to for with by as is are was were be been being has have had having do does did will would can could not no it its this that these those there
  he she they them his her their our we you i who whom whose which what when where than then so very just only also still now ever yet up down out off over under into onto about around after before since until
  while during between against versus vs per each every any all both more less few some many much other another own same such first game games match matches season seasons year years time times team teams player players school
  get gets got getting go goes going gone went come comes came coming make makes made making take takes took taken give gives given put puts play plays played playing run runs running ran set sets sit sits keep keeps kept look looks looking looked
  one two hot cold great good better big huge strong tough hard well really lately recently always never stopped stop fire unstoppable amazing impressive special key star stars talented athletic dangerous fun watch nice solid quick fast confident confidence shooting shooter shot shots career state his hers`
    .split(/\s+/)
    .filter(Boolean),
);

/** "captained" and "captain", "signed" and "sign", "brothers" and "brother" are one word. */
const IRREGULAR: Record<string, string> = {
  threw: "throw",
  thrown: "throw",
  ran: "run",
  caught: "catch",
  won: "win",
  children: "child",
  men: "man",
  women: "woman",
  began: "begin",
  began2: "begin",
};
export function stem(word: string): string {
  if (IRREGULAR[word]) return IRREGULAR[word];
  if (word.length <= 3 || /\d/.test(word)) return word;
  let base = word
    .replace(/(ies)$/, "y")
    .replace(/(sses)$/, "ss")
    .replace(/([^s])s$/, "$1");
  base = base.replace(/(ing|ed|er|ment|ion)$/, (end) => (base.length - end.length >= 3 ? "" : end));
  return base.replace(/(.)\1$/, "$1").replace(/e$/, "");
}

const isYear = (word: Word) => word.num !== null && !word.ordinal && /^(19|20)\d\d$/.test(word.digits);

/** What every word of a stretch means, for a headline and a sentence alike. */
function meaningsIn(words: readonly Word[], mentions: readonly Mention[], sport: string, skip: (i: number) => boolean): Map<string, number> {
  const own = counted(sport);
  const found = new Map<string, number>();
  const add = (meaning: string, at: number) => {
    if (!found.has(meaning)) found.set(meaning, at);
  };
  words.forEach((word, i) => {
    // "Struck out 11", and not "struck by a pitch".
    if (word.text === "struck" && words[i + 1]?.text !== "out") return;
    if (skip(i) || word.num !== null) return;
    const before = words[i - 1]?.text;
    const next = words[i + 1];
    // "away from 1,000", "shy of": short of something. "away" by itself is on the road.
    if (word.text === "away" && next?.text === "from") return add("need", i);
    if (
      word.text === "from" &&
      !(
        next &&
        (next.num !== null || /^(the|a|getting|becoming|reaching|his|her|their|tying|breaking)$/.test(next.text)) &&
        mentions.some((m) => m.to < i && i - m.to <= 3)
      )
    )
      return;
    if (word.text === "record" && /^(a|an)$/.test(words[i + 1]?.text ?? "")) return;
    // "41 more points and Bell moves into 5th"; "nobody has more sacks".
    if (word.text === "more" && words[i - 1]?.num != null) add("need", i);
    if (word.text === "more" && words.slice(Math.max(0, i - 7), i).some((w) => /^(nobody|none)$/.test(w.text))) add("lead", i);
    const meaning = MEANS[word.text];
    if (meaning === "high" && !/^(season|career|team|year|school)$/.test(before ?? "")) return;
    if (meaning) add(meaning, i);
    if (word.text === "best" && /^(season|career)$/.test(before ?? "")) add("high", i);
    const unit = unitOf(word.text);
    if (unit && own.has(unit)) add(unit, i);
    if (unit === "wins") add("win", i);
    if (unit === "losses") add("loss", i);
  });
  for (const mention of mentions) {
    if (skip(mention.from)) continue;
    if (mention.kind === "streak") {
      add("streak", mention.from);
      // "a 9-game hitting streak" has the hits in it.
      if (mention.unit && own.has(mention.unit)) add(mention.unit, mention.from);
    }
    if (mention.kind === "record" && mention.parts!.length > 1 && mention.parts![1] === 0) add("unbeaten", mention.from);
  }
  return found;
}

/** What may be said in place of it. */
const ALSO: Record<string, string[]> = {
  score: ["points", "goals", "runs", "homers", "touchdowns"],
  points: ["score"],
  goals: ["score"],
  runs: ["score"],
  win: ["beat"],
  beat: ["win"],
  deep: ["homers"],
  homers: ["deep"],
  fan: ["strikeouts"],
  need: [],
  record: [],
};

/** Words that are only the subject or the scene, not needed when the numbers are all there. */
const MILD = new Set(["lead", "score", "held"]);

/**
 * A storyline's or fact's main facts, or null when it has no clear one.
 * `names`: every word of the players' and teams' names, in lower case; who it's about is checked apart (listen.ts).
 */
export function readClues(text: string, sport: string, names: ReadonlySet<string>): Clues | null {
  const words = readWords(text.split(/\s+/));
  const mentions = readMentions(words);
  const gone = new Set<number>();

  let date: Clues["date"] = null;
  words.forEach((word, i) => {
    const month = monthOf(word.text);
    const day = words[i + 1];
    if (!month || !day || day.num === null || day.num > 31) return;
    date = { month, day: day.num };
    gone.add(i).add(i + 1);
  });

  let lastN: number | null = null;
  const numbers: Mention[] = [];
  const telling: string[] = [];
  for (const mention of mentions) {
    if (gone.has(mention.from)) continue;
    const first = words[mention.from];
    if (isYear(first)) telling.push(first.digits);
    else if (mention.kind === "junk" && /^(last|past|previous)$/.test(words[mention.from - 1]?.text ?? "")) lastN = mention.value;
    // A number that would be the clock or a score in a call is one of the words here ("two hours").
    else if (mention.kind === "junk" && !mention.parts) telling.push(mention.digits);
    else numbers.push(mention);
  }

  const inNumber = (i: number) => gone.has(i) || mentions.some((m) => i >= m.from && i <= m.to);
  const means = meaningsIn(words, mentions, sport, (i) => gone.has(i));
  const units = new Set(numbers.map((m) => m.unit).filter((unit): unit is string => Boolean(unit)));
  const needs = [...means.keys()].filter((meaning) => !units.has(meaning) && !(meaning === "win" && units.has("wins")) && meaning !== "streak");
  if (means.has("streak") && !numbers.some((m) => m.kind === "streak")) needs.push("streak");

  words.forEach((word, i) => {
    if (inNumber(i) || word.num !== null || word.record || MEANS[word.text] || EMPTY.has(word.text) || names.has(word.text)) return;
    const unit = unitOf(word.text);
    if (unit && (counted(sport).has(unit) || unit === "games" || unit === "wins" || unit === "losses")) return;
    if (word.text.length > 1) telling.push(stem(word.text));
  });
  const own = [...new Set(telling)];

  const main = needs.filter((need) => !MILD.has(need));
  const leads = needs.includes("lead") && [...means.keys()].some((m) => counted(sport).has(m) || m === "score");
  // A number that counts something in this sport, a streak or a record is a clear main fact by itself. Any other needs its words.
  const firm =
    numbers.some((m) => m.kind === "streak" || m.kind === "record" || (m.unit !== null && (counted(sport).has(m.unit) || FEATS.has(m.unit))) || m.percent) ||
    leads ||
    (numbers.length > 0 && main.length > 0) ||
    (date !== null && main.length > 0);
  const alone =
    !numbers.length &&
    !leads &&
    (main.includes("unbeaten") ||
      main.includes("hattrick") ||
      main.includes("series") ||
      main.includes("doubledouble") ||
      main.includes("tripledouble") ||
      main.length >= 2 ||
      (main.length === 1 && own.length > 0));
  const least = firm || alone ? Math.ceil(own.length / 2) : own.length <= 2 ? own.length : Math.ceil(own.length * 0.6);
  if (!firm && !alone && own.length < 2 && !(numbers.length && own.length)) return null;
  // Two bare ordinals or a lone number with nothing beside it say nothing that could be recognized.
  if (!firm && !alone && !own.length) return null;

  const only = numbers.length === 1 && lastN === null && !date ? numbers[0] : null;
  const counts = only?.kind === "count" && only.unit !== null;
  const mild = main.length === 0 && own.length === 0;
  return {
    numbers,
    lastN,
    needs,
    words: own,
    least,
    date,
    bare: Boolean(counts && mild),
    stat: only && only.kind === "count" && mild ? { value: only.digits, unit: only.unit ?? (needs.includes("score") ? "points" : null) } : null,
  };
}

/** A number on the board and a number said are the same one. */
function sameNumber(board: Mention, said: Mention, needs: readonly string[]): boolean {
  if (board.kind === "record" || board.kind === "of") {
    const parts = board.parts!;
    // "9 to 1" is a score: only for a storyline about one game's ("won the first meeting 64-61").
    const score = said.kind === "junk" && ["win", "loss", "beat", "meeting"].some((need) => needs.includes(need));
    return (said.kind === "record" || said.kind === "of" || score) && said.parts?.length === parts.length && parts.every((n, i) => n === said.parts![i]);
  }
  if (said.kind === "junk" || said.kind === "record" || said.kind === "of") return false;
  if (board.kind === "streak" || board.kind === "ordinal") {
    if (said.kind !== board.kind || said.value !== board.value) return false;
  } else {
    if (said.kind !== "count") return false;
    const equal = said.value === board.value && said.digits === board.digits;
    if (!equal && !meansNumber(said, board.digits)) return false;
    if (board.percent && !said.percent && Number.isInteger(said.value)) return false;
    if (!board.percent && said.percent) return false;
  }
  // "7 straight points" isn't seven straight wins. A unit only one of them names has to be somewhere in the storyline.
  const games = (unit: string | null) => unit === null || unit === "games";
  if (!games(board.unit) && !games(said.unit)) return board.unit === said.unit || Boolean(ALSO[board.unit!]?.includes(said.unit!));
  if (games(board.unit) && !games(said.unit)) {
    const unit = said.unit === "wins" ? "win" : said.unit === "losses" ? "loss" : said.unit!;
    return needs.some((need) => need === unit || ALSO[need]?.includes(unit));
  }
  return true;
}

export type Said = { from: number; to: number };

/** The places of a storyline's main facts in a stretch of a sentence, or null when it doesn't say them all. */
export function saysClues(clues: Clues, words: readonly Word[], mentions: readonly Mention[], sport: string, from: number, to: number): Said | null {
  const here = mentions.filter((m) => m.from >= from && m.to <= to);
  const outside = (i: number) => i < from || i > to;
  const means = meaningsIn(words, mentions, sport, outside);
  const marks: Marks = readMarks(words, from, to);
  const at: number[] = [];

  for (const number of clues.numbers) {
    const match = here.find((m) => sameNumber(number, m, clues.needs));
    if (match) {
      // "20+ in five straight" said "a game with 20, five straight": a counted thing the sentence never names isn't it.
      const own = number.unit;
      if (own && own !== "games" && !match.unit && !means.has(own) && !(ALSO[own] ?? []).some((other) => means.has(other)) && !usual(own, sport)) return null;
      at.push(match.from, match.to);
      continue;
    }
    if (number.unit === "games" && marks.lastN === number.value) continue;
    // "Unbeaten at home, 8-0": unbeaten at home says it.
    if (number.kind === "record" && number.parts!.at(-1) === 0 && clues.needs.includes("unbeaten") && means.has("unbeaten")) continue;
    return null;
  }
  if (clues.lastN !== null && marks.lastN !== clues.lastN && !here.some((m) => m.unit === "games" && m.value === clues.lastN)) return null;
  for (const need of clues.needs) {
    const found = [need, ...(ALSO[need] ?? [])].map((meaning) => means.get(meaning)).find((i) => i !== undefined);
    if (found !== undefined) at.push(found);
    // Who leads is said by the number itself: "Reyes has 42 threes this season".
    else if (!(MILD.has(need) && clues.numbers.length)) return null;
  }
  // Best on the team isn't best in the league.
  if (clues.needs.includes("lead") && !clues.numbers.length && means.has("league") !== clues.needs.includes("league")) return null;
  if (clues.date) {
    const { month, day } = clues.date;
    const i = words.findIndex((word, k) => k >= from && k <= to && monthOf(word.text) === month && words[k + 1]?.num === day);
    if (i < 0) return null;
    at.push(i, i + 1);
  }
  let told = 0;
  for (const word of clues.words) {
    const i = words.findIndex((w, k) => k >= from && k <= to && (w.num !== null ? w.digits === word : stem(w.text) === word));
    const run = i >= 0 ? null : here.find((m) => m.digits === word);
    if (i < 0 && !run) continue;
    told += 1;
    at.push(run ? run.from : i);
  }
  if (told < clues.least || !at.length) return null;
  if (clues.bare && !(marks.season || marks.average || marks.career || means.has("lead"))) return null;
  return { from: Math.min(...at), to: Math.max(...at) };
}

/** What a number with nothing named is taken for. */
const usual = (unit: string, sport: string) => sport === "basketball" && unit === "points";
