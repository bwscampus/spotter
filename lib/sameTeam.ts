import { plain } from "./samePlayer";
import type { TeamInfo } from "./upload/types";

// Whether two files are about the same team. On its own, so the browser can use it without the upload reader.

/** Words that don't tell two schools apart. */
const FILLER = new Set(["the", "of", "high", "school", "hs", "college", "university", "academy", "athletics", "community", "cc", "prep"]);

/** Short forms written either way. */
const SAME_WORD: Record<string, string> = { st: "saint", mt: "mount", ft: "fort" };

function schoolWords(school: string): string[] {
  return plain(school)
    .split(" ")
    .map((word) => SAME_WORD[word] ?? word)
    .filter((word) => word !== "" && !FILLER.has(word));
}

/** Every word of `short` is in `long`, or is the initials of words next to each other there ("la" for "los angeles"). */
function wordsCover(short: string[], long: string[]): boolean {
  return short.every(
    (word) =>
      long.includes(word) ||
      long.some((_, start) => {
        let letters = "";
        for (let end = start; end < long.length && letters.length < word.length; end++) letters += long[end][0];
        return word.length > 1 && letters === word;
      }),
  );
}

/**
 * Two school names are the same school when every word of the shorter one is
 * in the longer ("Lakeview" and "Lakeview Prep"; "LA Mission" and "Los Angeles
 * Mission"), or one is the other's initials ("OCC", "Orange Coast College").
 * One shared word isn't enough: "Santa Ana" and "Santa Monica" differ.
 */
export function sameSchool(a: string, b: string): boolean {
  const wordsA = schoolWords(a);
  const wordsB = schoolWords(b);
  if (wordsA.length === 0 || wordsB.length === 0) return true;
  const [short, long] = wordsA.length <= wordsB.length ? [wordsA, wordsB] : [wordsB, wordsA];
  if (wordsCover(short, long)) return true;
  const squash = (school: string) => plain(school).replace(/ /g, "");
  const initials = (school: string, skip: (word: string) => boolean) =>
    plain(school)
      .split(" ")
      .filter((word) => word !== "" && !skip(word))
      .map((word) => word[0])
      .join("");
  // "OCC" for "Orange Coast" too: the initials with or without a trailing College, High School or University.
  const forms = (school: string) => {
    const all = initials(school, (word) => word === "the" || word === "of");
    const core = initials(school, (word) => FILLER.has(word));
    return [all, core, `${core}c`, `${core}hs`, `${core}u`];
  };
  return forms(b).includes(squash(a)) || forms(a).includes(squash(b)) || spellsOut(squash(a), b) || spellsOut(squash(b), a);
}

/**
 * A short form that mixes whole words and first letters: "LAMC" for "LA Mission"
 * (la + m, and the C for College). The short form is one word of at least
 * three letters, and every word of the school must supply the start of it.
 */
function spellsOut(short: string, school: string): boolean {
  const words = plain(school)
    .split(" ")
    .filter((word) => word !== "" && !FILLER.has(word));
  if (words.length < 2 || short.length < 3 || plain(school).includes(short)) return false;
  const reads = (rest: string, from: number): boolean => {
    if (from === words.length) return rest === "";
    for (let len = Math.min(rest.length, words[from].length); len >= 1; len--) {
      if (words[from].startsWith(rest.slice(0, len)) && reads(rest.slice(len), from + 1)) return true;
    }
    return false;
  };
  return [short, ...["hs", "cc", "c", "u"].filter((end) => short.endsWith(end)).map((end) => short.slice(0, -end.length))].some(
    (form) => form.length >= 3 && reads(form, 0),
  );
}

/** Two sports are the same unless neither name holds the other ("Basketball" and "Women's Basketball" agree). */
export function sameSport(a: string, b: string): boolean {
  const x = plain(a);
  const y = plain(b);
  return x === "" || y === "" || x.includes(y) || y.includes(x);
}

/** Nothing in the two says they're different teams: a file that doesn't name its school or sport could be either's. */
export function couldBeSameTeam(a: TeamInfo, b: TeamInfo): boolean {
  if (a.school !== null && b.school !== null && !sameSchool(a.school, b.school)) return false;
  if (a.sportCode !== null && b.sportCode !== null && a.sportCode !== b.sportCode) return false;
  return a.sport === null || b.sport === null || sameSport(a.sport, b.sport);
}
