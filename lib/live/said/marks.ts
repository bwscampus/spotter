import type { Mention } from "./mentions";
import type { Word } from "./words";

// =============================================================================
// What a part of a sentence says about WHEN its numbers are from (Jed, Jan 1):
// a season number needs season wording ("this season", "a game", "coming in"),
// and words about tonight block it. A sentence is cut into parts, one thing
// said about one player each, so "averaging 18 a game, has 12 tonight" keeps
// its two numbers apart.
// =============================================================================

export type Marks = {
  /** "averaging", "a game", "per match". */
  average: boolean;
  /** "this season", "on the year", "coming in". */
  season: boolean;
  /** "over his last 5": how many games. */
  lastN: number | null;
  /** "last game", "last time out". */
  lastGame: boolean;
  /** "tonight", "already", "so far", "this half": about this game. */
  tonight: boolean;
  career: boolean;
  /** Said of another year, or not said of what is ("would", "if", "not"). */
  not: boolean;
};

const SEASON =
  /\b((this|on the|for the|of the|in the|all|during the|his|her|their) (season|year|campaign)|(coming|comes|came|come) in(to)?|entering|enters|entered|season total|to date|into (tonight|this (one|game|match|week)|the (game|match|night))|(entering|coming into) tonight)\b/;
const TONIGHT =
  /\b(tonight|already|so far|today|this (half|quarter|period|inning|game|match|set|afternoon|evening|frame|drive|possession|series|at bat|rally|shift|stretch)|(first|1st|2nd|second|opening) half|(the|a) (half|night|quarter|period|set|afternoon|evening)|halftime|through (# )?(quarters?|innings?|periods?|sets?)|in the (#|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)|on the (night|day)|right now|quick #)\b/;
/** "batting average" and "goals against average" are names of stats, not "averaging". */
const AVERAGE = /\b(averag(es|ing|ed)|(?<!against |batting |run )average of|(a|per|each|every) (game|night|match|contest|outing|ballgame))\b/;
const LAST_GAME = /\b(last|previous) (game|time out|time|match|night|week|outing|contest|start|friday|saturday|tuesday|wednesday|thursday|monday|sunday)\b/;
const OTHER_YEAR =
  /\b(last|previous|prior) (season|year|campaign|spring|summer|fall|autumn|winter)|\bago\b|\b(back )?in (19|20)\d\d\b|as (a )?(freshman|sophomore|junior)|(last|two|2) (seasons|years)\b/;
const MAYBE = /^(if|until|would|could|should|might|unless|not|never|hoping|hopes|looking|trying|wants|want)$/;
/** "If you missed it", "you don't see that often", "I don't blame them": said around a fact, not against it. */
const ASIDE =
  /\b(if you|you (do|will|might|may|could|would) not|i (do|did|can|would) not|(do|does|did|will|can) not (get|see|blame)|not (even close|surprisingly|to mention|bad)|(?<!they |we |you |i |who )do not|(that|it|this) would be|no doubt|why not|would you|could you|you (would|could|might|should))\b/g;

/** What the words from `from` to `to` say about when. Numbers read as "#". */
export function readMarks(words: readonly Word[], from: number, to: number): Marks {
  const said = words
    .slice(from, to + 1)
    .map((w) => (/^(19|20)\d\d$/.test(w.digits) ? w.digits : w.num !== null || w.record ? "#" : w.text))
    .join(" ");
  let lastN: number | null = null;
  for (let i = from; i < to; i++) {
    if (/^(last|past|previous)$/.test(words[i].text) && words[i + 1]?.num !== null && words[i + 1] !== undefined && !words[i + 1].ordinal) {
      const after = words[i + 2]?.text ?? "";
      // "in the last 5 plays", "the last 2 minutes" aren't games.
      if (
        !after ||
        /^(games?|matches|starts|outings|contests|meetings|he|she|they|and|is|has|averaging|with|ballgames)$/.test(after) ||
        i + 2 > to ||
        !/s$/.test(after)
      )
        lastN = words[i + 1].num;
      else return { average: false, season: false, lastN: null, lastGame: false, tonight: true, career: false, not: false };
    }
  }
  const season = SEASON.test(said);
  // "so far this season" and "coming into tonight" are season wording. "Already" never is.
  const without = said
    .replace(/\bso far (this|on the) (season|year)\b/g, "")
    .replace(/\b(coming |comes |came )?(into|entering|enters|coming in) (tonight|this (one|game|match)|the (game|match|night))\b/g, "");
  const about = without.replace(/\b(a|per|each|every|last) (night|game|match)\b/g, "");
  return {
    average: AVERAGE.test(said),
    season,
    lastN,
    lastGame: LAST_GAME.test(said),
    tonight: TONIGHT.test(about),
    career: /\b(career|all time)\b/.test(said),
    not: OTHER_YEAR.test(said) || /\b(used to|goal is|snap(s|ped)|halted|ended|broke|(was|were) .*\b(before|until))\b/.test(said),
  };
}

/** TUNING, in words: how far before something an "if" or a "not" still goes with it. */
const REACH = 10;

/**
 * Is what's said from `from` to `to` said not to be, or only maybe? "He's not averaging 18", "if he gets to 18 a game",
 * "needs 1 more to make it 4 straight" (`needs`: unless the fact itself is that something is needed).
 */
export function doubted(words: readonly Word[], from: number, to: number, needs = false): boolean {
  let start = Math.max(0, from - REACH);
  // "They haven't been the same away from here, they're 4 and 6": a new subject is a new thing said.
  for (let i = from - 1; i > start; i--) if (/^(he|she|they|but|and|because|so|why|well)$/.test(words[i].text)) start = i;
  const said = words
    .slice(start, Math.min(words.length, to + 3))
    .map((w) => w.text)
    .join(" ")
    .replace(ASIDE, "");
  return said.split(" ").some((word) => MAYBE.test(word) || (!needs && /^(need|needs|needing|needed)$/.test(word)));
}

export type Part = { from: number; to: number };

/** Where a new thing starts being said, once a number has been: "..., has 12 tonight", "but", "who is". */
const STARTS = /^(has|had|have|got|averaging|averages|shooting|shoots|batting|hitting|but|while|who|whose|he|she|they|and he|now|then|leads|checks|brings)$/;
const ADVERB = /^(tonight|already|today|now)$/;

/**
 * The parts of a sentence. `starts`: places where somebody is named, which begin
 * a new part too once the one before has a number. "14 goals and 19 assists
 * this season" stays whole, so both have its season wording.
 */
export function partsOf(words: readonly Word[], mentions: readonly Mention[], starts: ReadonlySet<number>): Part[] {
  const parts: Part[] = [];
  let from = 0;
  // After a score, only a new "he" is a new thing: "Wolves lead 17 to 12, he's averaging 17 a game".
  const numbered = (at: number) =>
    mentions.some((m) => (m.kind !== "junk" || (m.parts && /^(he|she|they)$/.test(words[at].text))) && m.from >= from && m.to < at);
  const inside = (at: number) => mentions.some((m) => at > m.from && at <= m.to);
  for (let at = 1; at < words.length; at++) {
    if (inside(at) || !numbered(at)) continue;
    const text = words[at].text;
    const ahead = words[at - 1].text === "the" ? (words[at - 2]?.text ?? "") : words[at - 1].text;
    const named = starts.has(at) && !/^(for|by|from|with|against|versus|vs|over|of|to|and)$/.test(ahead);
    if (!STARTS.test(text) && !named) continue;
    // "he has": one start, not two.
    let cut = at;
    // "18 a game, tonight has 12": the adverb goes with what follows. "Has 17 already, Wolves lead": with what was before a name.
    if (!named && cut - 1 > from && ADVERB.test(words[cut - 1].text)) cut -= 1;
    parts.push({ from, to: cut - 1 });
    from = cut;
  }
  parts.push({ from, to: words.length - 1 });
  return parts;
}
