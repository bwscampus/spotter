// =============================================================================
// Gray out when said (Jed, Jan 1): the words of a sentence, read the way an
// announcer means them. The same reading is used for what Deepgram sends and
// for the storylines and facts on the board, so "fifth straight", "5th
// straight" and "five straight" are one thing however they're written.
//
// What Deepgram really sends (checked Jan 1, numerals on, no punctuation):
// ".312" is "3 12", ".305" is "3 0 5", an ERA of 2.10 is "2 10" or "2.10",
// "eight and oh" is "8 and o" or "8 n o", "18 and a half" is "18.5".
//
// Pure and synchronous, like everything in this folder (TECH_RULES rule 1).
// =============================================================================

/** One word as said: lower case, no accents. `at` is its place in the words it was read from. */
export type Word = {
  text: string;
  at: number;
  /** Its value, when it's a number ("18.4", "1243", "5" for "5th"). */
  num: number | null;
  /** The digits as written ("12", "0", ".312"), to put "3 12" back together. */
  digits: string;
  ordinal: boolean;
  /** A record or score typed with dashes: "8-0", "7-0-1". */
  record?: number[];
};

/** A table looked up by any word somebody types or says: a plain object would answer "constructor" with JavaScript's own. */
export const table = <T>(entries: Record<string, T> = {}): Record<string, T> => Object.assign(Object.create(null) as Record<string, T>, entries);

const UNITS = table<number>();
"zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen"
  .split(" ")
  .forEach((word, i) => (UNITS[word] = i));
const TENS = table<number>();
"twenty thirty forty fifty sixty seventy eighty ninety".split(" ").forEach((word, i) => (TENS[word] = (i + 2) * 10));
const ORDINALS = table<number>();
"first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth".split(" ").forEach((word, i) => (ORDINALS[word] = i + 1));

const plain = (word: string) => word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[’‘]/g, "'").replace(/[–—]/g, "-");

/** Contractions, opened up so "hasn't lost" reads as "has not lost" and "he's" as "he is". */
function open(word: string): string[] {
  const not = word.match(/^(\w+)n't$/);
  if (not) return [not[1] === "ca" ? "can" : not[1] === "wo" ? "will" : not[1], "not"];
  const said = word.match(/^(he|she|it|that|who|they|we|there|what|here)'(s|re|ve|d|ll)$/);
  if (said) return [said[1], { s: "is", re: "are", ve: "have", d: "would", ll: "will" }[said[2]]!];
  return [word.replace(/'s$/, "").replace(/s'$/, "s").replace(/'/g, "")];
}

type Piece = { text: string; at: number };
const word = (piece: Piece): Word => ({ ...piece, num: null, digits: "", ordinal: false });
const number = (piece: Piece, num: number, digits = String(num), ordinal = false): Word => ({ ...piece, num, digits, ordinal });

const NUMBER = /^[+$]?(\d[\d,]*(?:\.\d+)?|\.\d+)(%?)$/;
const ORDINAL = /^(\d+)(st|nd|rd|th)$/;
const RECORD = /^\d{1,3}(?:-\d{1,3}){1,2}$/;

/** Two or three words that are one thing, and the one word they're read as. */
const PHRASES: [RegExp, string][] = [
  [/^double doubles?$/, "doubledouble"],
  [/^triple doubles?$/, "tripledouble"],
  [/^hat tricks?$/, "hattrick"],
  [/^home runs?$/, "homers"],
  [/^power plays?$/, "powerplay"],
  [/^free throws?$/, "freethrow"],
  [/^(foul|free throw) line$/, "freethrow"],
  [/^on base$/, "onbase"],
  [/^field goals?$/, "fieldgoal"],
  [/^(3|three) (pointers?|pointer|balls?)$/, "threes"],
  [/^(3|three) point (shooter|shooting|shots?|range|land|percentage|field)$/, "threes"],
  [/^(d|division) (2|two|ii)$/, "d2"],
  [/^(d|division) (1|one|i)$/, "d1"],
  [/^(d|division) (3|three|iii)$/, "d3"],
  [/^in a row$/, "straight"],
  [/^runs batted in$/, "rbi"],
  [/^runs patted in$/, "rbi"],
  [/^tackles for (a )?loss$/, "tfl"],
  [/^stolen bases?$/, "steals"],
  [/^forced fumbles?$/, "forcedfumbles"],
  [/^earned run average$/, "era"],
  [/^penalty minutes$/, "pim"],
  [/^goals against$/, "goalsagainst"],
  [/^shots on goal$/, "shots"],
  [/^face offs?$/, "faceoffs"],
  [/^from (3|three|deep|downtown|distance)$/, "from3"],
  [/^(beyond|behind) the arc$/, "from3"],
  [/^(not|never) (lost|lose|losing)$/, "unbeaten"],
  [/^(not|never) been beaten$/, "unbeaten"],
  [/^yet to lose$/, "unbeaten"],
  [/^e r a$/, "era"],
  [/^ball games?$/, "games"],
  // Home, when the team being talked about is the home team.
  [/^in this (building|gym|barn|place|house|rink|stadium|arena|ballpark|park)$/, "thisbuilding"],
  [/^on this (field|floor|court|ice|diamond)$/, "thisbuilding"],
];

/** Single words read as another. */
const SAME = table({
  "3s": "threes",
  homer: "homers",
  homered: "homers",
  hr: "homers",
  hrs: "homers",
  rbis: "rbi",
  ribbies: "rbi",
  ribby: "rbi",
  d2: "d2",
  consecutive: "straight",
  undefeated: "unbeaten",
  tfls: "tfl",
  percentage: "percentage",
  "%": "percent",
});

/** Words of a sentence, from Deepgram's words or typed text split at its spaces. */
export function readWords(said: readonly string[]): Word[] {
  const pieces: Piece[] = said.flatMap((raw, at) => {
    const bare = plain(raw).replace(/^["'([]+|[.,;:!?"')\]]+$/g, "");
    if (!bare) return [];
    if (RECORD.test(bare) || NUMBER.test(bare) || ORDINAL.test(bare)) return [{ text: bare, at }];
    return bare
      .split(/[-/]/)
      .filter(Boolean)
      .flatMap(open)
      .map((text) => ({ text, at }));
  });
  return numbers(phrases(pieces));
}

function phrases(pieces: Piece[]): Piece[] {
  const out: Piece[] = [];
  for (let i = 0; i < pieces.length; i++) {
    let took = 0;
    for (const size of [3, 2]) {
      const slice = pieces.slice(i, i + size);
      if (slice.length < size) continue;
      const text = slice.map((p) => p.text).join(" ");
      const found = PHRASES.find(([pattern]) => pattern.test(text));
      if (!found) continue;
      out.push({ text: found[1], at: pieces[i].at });
      took = size;
      break;
    }
    if (took) i += took - 1;
    else out.push({ ...pieces[i], text: SAME[pieces[i].text] ?? pieces[i].text });
  }
  return out;
}

/** Number words and digits as numbers. Deepgram writes most of them as digits itself; typed storylines and its misses don't. */
function numbers(pieces: Piece[]): Word[] {
  const out: Word[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i];
    const { text } = piece;
    const before = pieces[i - 1]?.text;
    const digits = text.match(NUMBER);
    if (RECORD.test(text)) {
      out.push({ ...word(piece), record: text.split("-").map(Number) });
      continue;
    }
    const nth = text.match(ORDINAL);
    if (nth) {
      out.push(number(piece, Number(nth[1]), nth[1], true));
      continue;
    }
    if (digits) {
      // "into this 1": not a number.
      if (text === "1" && /^(this|that|no|every|which|big)$/.test(before ?? "")) {
        out.push(word({ ...piece, text: "one" }));
        continue;
      }
      const written = digits[1].replace(/,/g, "");
      // "18 point 4".
      if (pieces[i + 1]?.text === "point" && /^\d$/.test(pieces[i + 2]?.text ?? "") && !written.includes(".")) {
        out.push(number(piece, Number(`${written}.${pieces[i + 2].text}`), `${written}.${pieces[i + 2].text}`));
        i += 2;
        continue;
      }
      out.push(number(piece, Number(written), written));
      if (digits[2]) out.push(word({ text: "percent", at: piece.at }));
      continue;
    }
    if (text in ORDINALS) {
      // "in the second half" is a number too; what it's the second of decides (numbers.ts).
      out.push(number(piece, ORDINALS[text], String(ORDINALS[text]), true));
      continue;
    }
    const counted = count(pieces, i);
    if (counted) {
      out.push(number(piece, counted.value, counted.digits));
      i += counted.took - 1;
      continue;
    }
    out.push(word(piece));
  }
  return out;
}

/** "twelve hundred", "two thousand one hundred and six", "a thousand", "twenty seven". */
function count(pieces: Piece[], from: number): { value: number; digits: string; took: number } | null {
  const first = pieces[from].text;
  if (first === "one" && /^(this|that|no|every|which|big|the)$/.test(pieces[from - 1]?.text ?? "")) return null;
  let total = 0;
  let part = 0;
  let took = 0;
  let any = false;
  for (let i = from; i < pieces.length; i++) {
    const { text } = pieces[i];
    if (text in UNITS) {
      // "three twelve" is a batting average said in two numbers: each stays on its own.
      if (any && !(part % 100 === 0 ? part > 0 || total > 0 : part % 10 === 0 && UNITS[text] < 10 && part % 100 >= 20)) break;
      part += UNITS[text];
    } else if (text in TENS) {
      if (any && !(part > 0 ? part % 100 === 0 : total > 0)) break;
      part += TENS[text];
    } else if (text === "hundred") {
      if (!any && i !== from) break;
      part = (any ? part : 1) * 100;
    } else if (text === "thousand") {
      total += (any ? part : 1) * 1000;
      part = 0;
    } else if (text === "and" && any && (part >= 100 || total > 0) && part % 100 === 0 && [UNITS, TENS].some((words) => (pieces[i + 1]?.text ?? "") in words))
      continue;
    else break;
    any = true;
    took = i - from + 1;
  }
  return any ? { value: total + part, digits: String(total + part), took } : null;
}
