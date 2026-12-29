import type { FileAnswer } from "./normalize";
import type { Player, PlayerRef, Problem, StatRow, StatRowRef } from "./types";

// =============================================================================
// The checks Jed asked for (Dec 1), worked out in code from what was read, so
// they're the same every time:
//   - not_on_roster: a stats row with no player on a roster in the same upload
//   - duplicate_number: one number on two players in one roster. Flagged, never
//     merged: brothers on offense and defense can share it (DEV_NOTES)
//   - level_mismatch: one school, two levels (JV and varsity)
//   - different_team: a file about another school
//   - unsure_name: a name the model couldn't read clearly
// "Players with no stats" is deliberately not a problem (Jed, Dec 1).
// =============================================================================

export type ReadFile = { index: number; answer: FileAnswer };

/** Lowercase, accents off, punctuation gone, spaces collapsed. */
export function plain(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A last name without a suffix, for matching ("Smith Jr." is "smith"). */
function surname(last: string): string {
  return plain(last).replace(/\s+(jr|sr|ii|iii|iv|v)$/, "");
}

export function findProblems(files: readonly ReadFile[]): Problem[] {
  return [...rosterProblems(files), ...notOnRoster(files), ...teamProblems(files)];
}

function rosterProblems(files: readonly ReadFile[]): Problem[] {
  const problems: Problem[] = [];
  for (const { index, answer } of files) {
    const byNumber = new Map<string, PlayerRef[]>();
    answer.players.forEach((player, i) => {
      if (player.unsure) problems.push({ code: "unsure_name", player: { file: index, player: i } });
      if (player.number === null) return;
      // "0" and "00" are different numbers, so the number is compared exactly as printed.
      const refs = byNumber.get(player.number) ?? [];
      refs.push({ file: index, player: i });
      byNumber.set(player.number, refs);
    });
    for (const [number, players] of byNumber) if (players.length > 1) problems.push({ code: "duplicate_number", number, players });
  }
  return problems;
}

/** "05" on a stats sheet is "5" on the roster. */
const sameNumber = (a: string, b: string): boolean => a === b || (/^\d+$/.test(a) && /^\d+$/.test(b) && Number(a) === Number(b));

/**
 * Whether a stats row is this roster player: the same surname (accents, case
 * and suffixes aside), then the number or the first initial when both sides
 * give one. College stats sheets print every number with two digits, so "05"
 * is "5" unless the first names say otherwise. A row with no surname goes by its
 * number alone; there "0" and "00" stay two players.
 */
export function statRowIsPlayer(row: Pick<StatRow, "number" | "first" | "last">, player: Pick<Player, "number" | "first" | "last">): boolean {
  const last = row.last ? surname(row.last) : "";
  const first = row.first ? plain(row.first) : "";
  if (last !== "" && surname(player.last) === last) {
    if (row.number !== null && player.number !== null && row.number !== player.number)
      return sameNumber(row.number, player.number) && (first === "" || player.first === "" || plain(player.first)[0] === first[0]);
    if (row.number !== null && player.number !== null) return true;
    if (first !== "" && player.first !== "") return plain(player.first)[0] === first[0];
    return true;
  }
  if (last !== "" || row.number === null || player.number === null) return false;
  return row.number === player.number || (Number(row.number) > 0 && sameNumber(row.number, player.number));
}

function notOnRoster(files: readonly ReadFile[]): Problem[] {
  const roster = files.filter((file) => file.answer.kinds.includes("roster")).flatMap((file) => file.answer.players);
  // Without a roster in the upload there's nothing to check against.
  if (roster.length === 0) return [];
  const problems: Problem[] = [];
  for (const { index, answer } of files) {
    answer.stats.forEach((table, t) =>
      table.rows.forEach((row, r) => {
        const found = roster.some((player) => statRowIsPlayer(row, player));
        const ref: StatRowRef = { file: index, table: t, row: r };
        if (!found) problems.push({ code: "not_on_roster", row: ref });
      }),
    );
  }
  return problems;
}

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

function teamProblems(files: readonly ReadFile[]): Problem[] {
  const known = files.filter((file) => file.answer.team.school !== null || file.answer.team.sport !== null);
  if (known.length < 2) return [];
  // The team the upload is about: the first roster's, or the first file's that names one.
  const anchor = known.find((file) => file.answer.kinds.includes("roster")) ?? known[0];
  const { school, sport } = anchor.answer.team;
  const problems: Problem[] = [];

  // Another team: a different school, or a different sport (a page that never prints its school can still say its sport).
  const differs = (file: ReadFile) => {
    const team = file.answer.team;
    if (school !== null && team.school !== null && !sameSchool(school, team.school)) return true;
    return sport !== null && team.sport !== null && !sameSport(sport, team.sport);
  };
  const others = known.filter((file) => file !== anchor && differs(file));
  if (others.length > 0) problems.push({ code: "different_team", files: others.map((file) => file.index) });

  // JV and varsity: files that name the same school as the anchor, with a level.
  if (school !== null) {
    const sameTeam = known.filter((file) => file === anchor || (file.answer.team.school !== null && !differs(file)));
    const levelled = sameTeam.filter((file) => file.answer.team.level !== null);
    if (new Set(levelled.map((file) => file.answer.team.level)).size > 1) problems.push({ code: "level_mismatch", files: levelled.map((file) => file.index) });
  }
  return problems;
}
