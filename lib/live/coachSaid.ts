import type { DeepgramResults } from "@/lib/deepgram/config";
import { compileWatchlist, normalizeWord, phoneticKeys, scanWords, scoreAgainst, type CompiledEntry } from "@/lib/matching/matcher";
import { spokenForms } from "@/lib/rosters/spokenForms";
import { stripSuffix } from "@/lib/rosters/suffix";
import { onlyGameWords } from "./gameWords";

// =============================================================================
// Hearing a head coach's name (Jed, Jan 2). On the voice path (TECH_RULES rule
// 1): synchronous, in memory, with the matcher's own scoring used as it is.
//
// A wrong card on air is worse than a missed one, so a last name needs help:
//   - "Coach Whitlow" or "Dana Whitlow": a near hearing counts, in Deepgram's first guesses too.
//   - "Whitlow" alone: only word for word, only in the settled words, and never when a player could be meant
//     (the same last name, or one that sounds like it), or when it's an ordinary word or part of a team's name.
// =============================================================================

type Side = "home" | "away";
type Person = { first: string | null; last: string };
type TeamNames = { school: string; mascot: string; coach: string | null; players: readonly Person[] };

type Ear = {
  side: Side;
  entries: CompiledEntry[];
  first: CompiledEntry[];
  /** What the last name alone has to be, letter for letter. Empty: it needs "Coach" or the first name. */
  alone: ReadonlySet<string>;
  /** The other coach, or a player, has both the same names or the same last name: which words still say who. */
  byTitle: boolean;
  byFirst: boolean;
};
export type CoachEars = readonly Ear[];

/** Last names an announcer also says as words. Alone they're never the coach. */
const ORDINARY = new Set(
  (
    "young long short little strong sharp quick swift wise good best moody savage rich noble early new man price banks bank hill hills field fields rose stone wood woods " +
    "rivers brooks lake forest park parks west north south east white black brown green gray grey gold silver day may march june august summers winter winters snow frost rain " +
    "king prince duke bishop pope knight page cook baker carpenter mason miller fisher hunter archer shepherd butler porter carter turner walker rider driver marshall major judge law " +
    "power powers love joy hope grace faith bell ball hand hands head foot legg armstrong cross street lane rhodes bridges gates hall church house holmes case chance chase " +
    "fox wolf bear bird crane drake swan hart lamb bull buck bass pike crow wing wings star starr sky moon day french english england ireland holland london paris york " +
    "post key keys ford poole wells waters will wills bill frank grant mark marks rob art dean gene ray ware weary wright rush speed sharpe battle battles best low lowe high " +
    "first second third half more moore much most less back front down up over cash penny dollar money case cook cole coal burns burn bolt fire flood storm gale hale hail blue blew " +
    "self person people friend friends guy guys boy boys girl girls child childs sun sunday friday monday tuesday wednesday thursday saturday home away guest visitor guard center forward point block pick"
  ).split(" "),
);
/** "Van Horn", "De La Cruz": the last name starts at the first of these. */
const PARTICLES = new Set(["van", "von", "de", "la", "del", "der", "den", "di", "da", "le", "st", "mc", "mac", "el", "al", "bin", "ben", "o"]);

/** "Veronica Nolt" into the names an announcer says. */
export function coachNames(whole: string): { first: string | null; last: string } | null {
  const words = stripSuffix(whole.replace(/["“”(].*?["“”)]/g, " "))
    .split(/\s+/)
    .filter((word) => normalizeWord(word) && !/^(dr|mr|mrs|ms|coach|head)\.?$/i.test(word));
  if (!words.length) return null;
  let at = words.length - 1;
  while (at > 1 && PARTICLES.has(normalizeWord(words[at - 1]))) at -= 1;
  return { first: at > 0 ? words[0] : null, last: words.slice(at).join(" ") };
}

const near = (text: string, entry: CompiledEntry) => {
  const { score, minScore } = scoreAgainst(text, phoneticKeys(text), entry);
  return score >= minScore;
};
const bare = (text: string) => text.split(/\s+/).map(normalizeWord).join("");

/** Made once, before the mic turns on. */
export function buildCoachEars(game: Record<Side, TeamNames>): CoachEars {
  const players = [...game.home.players, ...game.away.players];
  const taken = new Set([game.home, game.away].flatMap((team) => `${team.school} ${team.mascot}`.split(/[\s-]+/).map(normalizeWord)));
  const named = (["away", "home"] as const).flatMap((side) => {
    const names = coachNames(game[side].coach ?? "");
    return names ? [{ side, ...names, forms: spokenForms(names.last) }] : [];
  });
  return named.flatMap(({ side, first, last, forms }): Ear[] => {
    if (!forms.length) return [];
    const others = named.filter((coach) => coach.side !== side);
    const entries = compileWatchlist([{ name: last, aliases: forms }]);
    const sameLast = (name: string) => spokenForms(name).some((form) => forms.includes(form));
    const sameFirst = (name: string | null) => bare(name ?? "") === bare(first ?? "");
    const couldBePlayer = (form: string) =>
      players.some((player) => compileWatchlist([{ name: player.last, aliases: spokenForms(player.last) }]).some((entry) => near(form, entry)));
    const shared = others.some((coach) => sameLast(coach.last));
    return [
      {
        side,
        entries,
        first: first ? compileWatchlist([{ name: first, aliases: [] }]) : [],
        alone: new Set(
          shared || players.some((player) => sameLast(player.last))
            ? []
            : forms.filter((form) => form.length > 2 && !ORDINARY.has(form) && !onlyGameWords(form) && !taken.has(form) && !couldBePlayer(form)),
        ),
        byTitle: !shared,
        byFirst: first !== null && ![...others, ...players].some((person) => sameLast(person.last) && sameFirst(person.first)),
      },
    ];
  });
}

/** What was already answered: a name comes in several results, and opens its card once. `guess`: not in settled words yet. */
export type CoachMemory = { connection: number | null; heard: { side: Side; start: number; guess: boolean }[] };
export const noCoachesHeard = (): CoachMemory => ({ connection: null, heard: [] });

export interface CoachHeard {
  /** The last coach in these words, the place of the word, and whether this is the first we've heard of it. */
  last: { side: Side; at: number; fresh: boolean } | null;
  /** Coaches a first guess had that the settled words don't: never said after all. */
  gone: Side[];
}

/** TUNING, in seconds: the same name this close to one already heard is that one again, in a later guess. */
const SAME = 0.6;

/** Which coach these words name. Nothing is kept but whose name it was and when. */
export function hearCoach(ears: CoachEars, memory: CoachMemory, results: DeepgramResults, connectionId: number): CoachHeard {
  if (memory.connection !== connectionId) {
    memory.connection = connectionId;
    memory.heard = [];
  }
  const words = results.channel.alternatives[0]?.words ?? [];
  const said: { side: Side; start: number; at: number }[] = [];
  for (const ear of ears) {
    for (const match of scanWords(words, ear.entries).matches) {
      if (match.score < 1 && onlyGameWords(match.word)) continue;
      const before = normalizeWord(words[match.firstIndex - 1]?.word ?? "");
      const titled = ear.byTitle && before === "coach";
      const byName = ear.byFirst && before !== "" && ear.first.some((entry) => near(before, entry));
      if (titled || byName || (results.is_final && ear.alone.has(bare(match.word)))) said.push({ side: ear.side, start: match.start, at: match.lastIndex });
    }
  }
  said.sort((a, b) => a.at - b.at);
  const same = (one: { side: Side; start: number }, other: { side: Side; start: number }) =>
    one.side === other.side && Math.abs(one.start - other.start) < SAME;
  const last = said.at(-1) ?? null;
  const fresh = last !== null && !memory.heard.some((one) => same(one, last));
  const gone: Side[] = [];
  if (results.is_final) {
    const end = results.start + results.duration;
    memory.heard = memory.heard.filter((one) => {
      if (!one.guess || one.start < results.start - SAME || one.start > end || said.some((now) => same(one, now))) return true;
      gone.push(one.side);
      return false;
    });
  }
  for (const now of said) {
    const had = memory.heard.find((one) => same(one, now));
    if (had) had.guess &&= !results.is_final;
    else memory.heard = [...memory.heard.slice(-7), { side: now.side, start: now.start, guess: !results.is_final }];
  }
  return { last: last && { side: last.side, at: last.at, fresh }, gone };
}
