import type { DeepgramResults, DeepgramWord } from "@/lib/deepgram/config";
import { buildTeamCues } from "@/lib/game/teamCues";
import type { LogRow } from "@/lib/matching/matchLog";
import { compileWatchlist, normalizeWord, phoneticKeys, scoreAgainst } from "@/lib/matching/matcher";
import { SpotterEngine, type SpotOutcome } from "@/lib/matching/SpotterEngine";
import { buildGameWatchlist, buildJerseyIndex, type GamePlayer } from "@/lib/rosters/buildWatchlist";
import { SPORTS as ROSTER_SPORTS, type Sport, type SpotMode } from "@/lib/rosters/types";
import { CALL_WORDS, onlyGameWords } from "./gameWords";
import { scoringBefore } from "./scoringWords";

// =============================================================================
// Voice on the live board (Phase 5, Jed, Dec 3). TECH_RULES rule 1: mic, then
// Deepgram, then our matcher in the browser, then the board, with nothing on
// that path awaiting, fetching or touching storage.
//
// buildVoice runs before the mic turns on and makes everything the path needs:
// the matcher (lib/matching, used as it is, never changed here), the words
// Deepgram is told to listen for, and the link from the matcher's players to
// the board's tiles. step() is the path's one decision, pure and synchronous:
// from what the matcher just said, which tiles open (and whether a scoring
// word came first) and which close. The live screen writes them to the DOM.
//
// The matcher keeps its own list of who is up (three at most, newest first).
// The board follows its changes, not its whole list: a tile the announcer
// closed by hand stays closed until the name is said again.
// =============================================================================

/** One player as the voice step reads them: the board's id and what the matcher listens for. */
export interface VoicePlayer {
  /** roster_players.id, the id the board's tiles carry. */
  rosterId: string;
  jersey: string | null;
  first_name: string | null;
  last_name: string;
  /** Every way the last name can come back from Deepgram (lib/rosters/spokenForms.ts). */
  spoken_forms: string[];
  /** "off" never opens; "exact_only" opens only on a perfect hearing. */
  spot_mode: SpotMode;
}

export interface VoiceGame {
  sport: string;
  home: { school: string; mascot: string };
  away: { school: string; mascot: string };
  voice: { home: VoicePlayer[]; away: VoicePlayer[] };
}

/**
 * The most names Deepgram is told to listen for, however short they are
 * (NAMES_MAX_LETTERS is the other limit). Two football rosters can be past
 * either: the game keeps the teams' names and the first players of each
 * roster, in roster order, and everyone is still listened for.
 */
export const MAX_KEYTERMS = 100;

export interface Voice {
  engine: SpotterEngine;
  keyterms: string[];
  /** The matcher's player key ("Carter#1") to the board's player id. */
  idOfSlot: ReadonlyMap<string, string>;
  sport: string;
}

const asSport = (sport: string): Sport | null => ((ROSTER_SPORTS as readonly string[]).includes(sport) ? (sport as Sport) : null);

/** Everything the voice path needs, made once before the mic turns on. */
export function buildVoice(game: VoiceGame): Voice {
  const asGame = (p: VoicePlayer): GamePlayer => ({
    rosterId: p.rosterId,
    jersey: p.jersey,
    first_name: p.first_name,
    last_name: p.last_name,
    spoken_forms: p.spoken_forms,
    spot_mode: p.spot_mode,
  });
  const { entries } = buildGameWatchlist(game.voice.home.map(asGame), game.voice.away.map(asGame));
  const teamCues = buildTeamCues(
    { school: game.home.school, mascot: game.home.mascot || null, wearing: null },
    { school: game.away.school, mascot: game.away.mascot || null, wearing: null },
  );
  const engine = new SpotterEngine(entries, { sport: asSport(game.sport), teamCues });

  // The same keys the matcher makes for itself (lib/rosters/buildWatchlist.ts).
  const idOfSlot = new Map<string, string>();
  for (const [key, slot] of buildJerseyIndex(entries).byKey) if (slot.player.rosterId) idOfSlot.set(key, slot.player.rosterId);

  return { engine, keyterms: keytermsFor(game, entries), idOfSlot, sport: game.sport };
}

/**
 * The most letters of names Deepgram is sent, team names included. Past 500
 * tokens it refuses the whole connection, so the game gets no voice at all, and
 * only Deepgram can count its tokens. Measured with made-up rosters (Jan 1):
 * counted by lettersOf, the lists that fit least were Vietnamese-style names
 * with every accent (620) and nothing but consonant clusters (659); hard names
 * without accents took 792 or more.
 */
export const NAMES_MAX_LETTERS = 600;

/** A list's length as Deepgram feels it: spaces count, and a letter with an accent, or outside A to Z, costs about as much as three. */
const lettersOf = (terms: readonly string[]) => {
  const text = terms.join(" ");
  return text.length + 2 * (text.match(/[^\x00-\x7f]/g)?.length ?? 0);
};

/**
 * The sport's everyday words go too only when the whole list stays this short,
 * in letters. They're plain English, about a token each, so they cost Deepgram
 * far less than names do.
 */
export const KEYTERMS_MAX_LETTERS = 800;

/**
 * Both teams' names first, then the last names, the two teams taking turns so
 * neither loses its boost to the other, then the sport's everyday words: told
 * only names, Deepgram hears them in other words, in its settled words too
 * (Jan 1). A game too big for both keeps the names, and one too big for all
 * its names (football) keeps the top of each roster.
 */
function keytermsFor(game: VoiceGame, entries: ReturnType<typeof buildGameWatchlist>["entries"]): string[] {
  const terms: string[] = [];
  const seen = new Set<string>();
  const add = (term: string | null | undefined) => {
    const t = (term ?? "").trim();
    if (!t || seen.has(t.toLowerCase())) return;
    seen.add(t.toLowerCase());
    terms.push(t);
  };
  for (const team of [game.home, game.away]) {
    add(team.school);
    add(team.mascot);
  }
  const sides: Record<"H" | "A", string[]> = { H: [], A: [] };
  for (const entry of entries) sides[entry.players?.[0]?.side ?? "H"].push(entry.keyterm ?? entry.name);
  for (let i = 0; i < Math.max(sides.H.length, sides.A.length); i++) {
    add(sides.H[i]);
    add(sides.A[i]);
  }
  const names: string[] = [];
  for (const term of terms) {
    if (names.length === MAX_KEYTERMS || lettersOf([...names, term]) > NAMES_MAX_LETTERS) break;
    names.push(term);
  }
  // Not a word that sounds like somebody in this game: told "steal", Deepgram would write it for Steele.
  const compiled = compileWatchlist(entries);
  const soundsLikeAName = (word: string) => {
    const text = normalizeWord(word);
    return compiled.some((entry) => {
      const { score, minScore } = scoreAgainst(text, phoneticKeys(text), entry);
      return score >= minScore;
    });
  };
  const words = (CALL_WORDS[game.sport] ?? []).filter((term) => !term.split(" ").some(soundsLikeAName));
  const withWords = [...names, ...words];
  return lettersOf(withWords) <= KEYTERMS_MAX_LETTERS ? withWords : names;
}

/**
 * The matcher on one Deepgram result, with game words taken back (Jed, Dec 3):
 * a near hearing of a name in a game word ("quarter" for Carter) is undone by
 * the matcher's own take-back before the board sees it, so whoever it pushed
 * off stays up. It's logged as a near miss, "game_word", not as the announcer
 * saying it was wrong. Synchronous, like everything on the voice path.
 */
export function hear(voice: Pick<Voice, "engine" | "idOfSlot">, results: DeepgramResults, connectionId: number, now?: number, wallTime?: number): SpotOutcome {
  const outcome = voice.engine.process(results, connectionId, now, wallTime);
  let { display } = outcome;
  const rows: LogRow[] = [];
  for (const row of outcome.rows) {
    if (row.type !== "match" || !mistaken(row)) {
      rows.push(row);
      continue;
    }
    const up = (display?.players ?? []).map((p) => p.rosterId ?? "");
    const slot = (row.slots ?? []).map((key) => up.indexOf(voice.idOfSlot.get(key) ?? "")).find((at) => at >= 0);
    if (slot === undefined) {
      rows.push(row);
      continue;
    }
    const taken = voice.engine.markSlotWrong(slot, wallTime);
    display = taken.display ?? display;
    // Its match row and the take-back's "wrong" become one near miss; whoever comes back up never went down on the board.
    rows.push({ ...row, type: "near_miss", reason: "game_word", latencyMs: null, domMs: null });
  }
  return { display, rows };
}

/**
 * The announcer closed this slot's tile with a key. The matcher takes back one
 * hearing at a time, and puts up the next when the name was said again since
 * ("Nguyen ... Nguyen", then Esc): every one goes, or the tile would close and
 * open again at once. Logged as the one wrong match it is.
 */
export function takeBack(voice: Pick<Voice, "engine" | "idOfSlot">, slot: number, wallTime?: number): SpotOutcome {
  const first = voice.engine.markSlotWrong(slot, wallTime);
  let display = first.display;
  let next = first.rows.find((row) => row.type === "match");
  while (next) {
    const ids = (next.slots ?? []).map((key) => voice.idOfSlot.get(key));
    const at = (display?.players ?? []).findIndex((p) => ids.includes(p.rosterId ?? ""));
    if (at < 0) break;
    const more = voice.engine.markSlotWrong(at, wallTime);
    display = more.display ?? display;
    next = more.rows.find((row) => row.type === "match");
  }
  return { ...first, display, rows: first.rows.filter((row) => row.type !== "match") };
}

/** The log's row for a tile that a repeat opened and the announcer closed with a key: the matcher no longer had that player up, so it has nothing to take back. */
export const wrongHearing = (row: LogRow, wallTime = Date.now()): LogRow => ({
  ...row,
  at: new Date(wallTime).toISOString(),
  type: "wrong",
  reason: "announcer_said_wrong",
});

/** One tile the step opens. */
export interface Opening {
  id: string;
  /** A scoring word came just before the name: the tile leads with scoring stats. */
  scoring: boolean;
  /** Others the same words opened with this player (a shared last name), for the × presses. */
  namesakes: string[];
  /** Said again a moment later, in this row: opens only a tile that isn't up any more. */
  again?: LogRow;
  /** Where a held number was said: only settled words that reach it decide it. */
  said?: { connection: number; at: number };
}

export interface Step {
  /** Oldest first, so the last one opened is the newest. */
  open: Opening[];
  close: string[];
  /** The matcher's players up after this, newest first, as board ids. */
  shown: string[];
  /** Players a number alone put up in a first guess, waiting for the settled words (Jed, Dec 3). */
  held: Opening[];
  /** Tiles to close once nothing is held: what a held player pushed off may come back if the guess is taken back. */
  deferred: string[];
}

/** What a result says about the words before it: are they settled, and how far into the audio. */
export interface Stretch {
  /** Did these words settle (Deepgram's is_final)? A first guess is not settled. */
  final: boolean;
  /** Seconds into its connection's audio where the result ends. Deepgram's clock starts over on each connection. */
  to: number;
  connection: number;
}

export const stretchOf = (results: DeepgramResults, connection: number): Stretch => ({
  final: results.is_final,
  to: results.start + results.duration,
  connection,
});

/** No words at all: what a close key's step goes by. */
export const NO_WORDS: Stretch = { final: false, to: 0, connection: 0 };

/** What the last step left for the next one: nothing held, nothing deferred. */
export interface Waiting extends Stretch {
  held: readonly Opening[];
  deferred: readonly string[];
}

/** No first guesses waiting: what a settled result, or the first one, starts from. */
export const SETTLED: Waiting = { final: true, to: 0, connection: 0, held: [], deferred: [] };

/** Results can shift a word's timing a little: the matcher's own allowance when settled words take a guess back (SAME_UTTERANCE_SECONDS). */
const SHIFT_SECONDS = 0.4;

/**
 * Do these settled words decide a held number? Deepgram often settles the words
 * before a number while the number itself is still a guess: then it keeps
 * waiting. One from before a reconnect is decided by the first settled words.
 */
const decides = (now: Stretch, held: Opening) => now.final && (held.said?.connection !== now.connection || held.said.at <= now.to + SHIFT_SECONDS);

/** Spoken numbers as Deepgram may write them; digits normalize to nothing. */
const NUMBER_WORDS = new Set(
  "zero oh double one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred".split(
    " ",
  ),
);

/** Did the matcher hear a name in this row's words, not only a number? ("pruitt 0" yes, "13" and "double" no.) */
const heardAName = (row: LogRow) =>
  row.word
    .split(/\s+/)
    .map(normalizeWord)
    .some((w) => w.length > 0 && !NUMBER_WORDS.has(w));

/** A number alone ("number thirteen", "Comets thirteen"), with no name heard: a first guess of it waits (Jed, Dec 3). */
const byNumberOnly = (row: LogRow) => (row.cue === "explicit" || row.cue === "team") && !heardAName(row);

/** A game word taken for a name it's near ("quarter" for Carter). */
const mistaken = (row: LogRow) => !row.cue && row.score < 1 && onlyGameWords(row.word);

/** Where in the words the row's name (or the number that cued it) was said: its first word, the last time it appears. */
function whereSaid(words: readonly DeepgramWord[], row: LogRow): number {
  const said = words.map((w) => normalizeWord(w.word));
  let at = -1;
  for (const text of [row.word, row.cueWord]) {
    const first = normalizeWord((text ?? "").split(/\s+/)[0] ?? "");
    if (!first) continue;
    const i = said.lastIndexOf(first);
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  return at;
}

/** When the number itself was said: its digits, or for one heard as words, the first number at or after its cue ("number", "Comets"). */
function numberStart(words: readonly DeepgramWord[], row: LogRow, cue: number): number {
  const from = Math.max(cue, 0);
  const digits = words.findIndex((w) => w.word === row.word);
  const number = digits >= 0 ? digits : words.findIndex((w, i) => i >= from && (/\d/.test(w.word) || NUMBER_WORDS.has(normalizeWord(w.word))));
  return words[number < 0 ? from : number]?.start ?? 0;
}

/**
 * The voice path's one decision. `shown` is the matcher's list after the last
 * step; `picks` are the players who open when their shared last name is said
 * alone; `waiting` is what the last step held back. Synchronous, and reads
 * nothing but its arguments.
 *
 * - A match opens its players. Said again while its tile is up, nothing
 *   changes (the writer leaves an open tile as it is); said again after it's
 *   gone, it opens.
 * - When one name opens two or more players and the game has a pick among
 *   them, only the pick opens. With no pick, they all open (Jed, Dec 3).
 * - A player the matcher no longer has up (a fourth pushed them off, or a
 *   final result took the name back) closes.
 * - A number alone in Deepgram's first guess ("thirteen" can come back as
 *   "thirty") is held, and opens when its own words settle and keep it; a
 *   name opens at once (Jed, Dec 3). While anything is held, closes wait too, so a
 *   tile the guess pushed off isn't closed for nothing.
 */
export function step(
  voice: Pick<Voice, "idOfSlot" | "sport">,
  shown: readonly string[],
  outcome: SpotOutcome,
  words: readonly DeepgramWord[],
  picks: ReadonlySet<string>,
  waiting: Waiting = SETTLED,
): Step {
  const now = outcome.display ? outcome.display.players.map((p) => p.rosterId ?? "").filter((id) => id.length > 0) : [...shown];

  const texts = words.map((w) => w.word);
  const wasHeld = new Set(waiting.held.map((h) => h.id));
  // On the board already: a first guess naming them again changes nothing, so it never waits.
  const upBefore = new Set(shown.filter((id) => !wasHeld.has(id)));
  const open = new Map<string, Opening>();
  const held = new Map<string, Opening>();
  // Still up and still waiting from before: opened now if its own words settled.
  for (const h of waiting.held) if (now.includes(h.id)) (decides(waiting, h) ? open : held).set(h.id, h);
  for (const row of outcome.rows) {
    let ids = (row.slots ?? []).map((slot) => voice.idOfSlot.get(slot)).filter((id): id is string => Boolean(id) && now.includes(id!));
    // Said again within the matcher's 4 seconds. A held player's name heard again opens them: names never wait.
    // Anyone else's tile may be down since, pushed off by three more names or closed by hand, and opens again.
    const again = row.type === "repeat";
    if (again) {
      if (heardAName(row))
        for (const id of ids.filter((id) => held.has(id))) {
          open.set(id, held.get(id)!);
          held.delete(id);
        }
      if ((!waiting.final && byNumberOnly(row)) || mistaken(row)) continue;
      ids = (row.slots ?? []).map((slot) => voice.idOfSlot.get(slot)).filter((id): id is string => Boolean(id) && !open.has(id!));
    } else if (row.type !== "match") continue;
    if (ids.length > 1 && ids.some((id) => picks.has(id))) ids = ids.filter((id) => picks.has(id));
    const at = whereSaid(words, row);
    const scoring = at > 0 && scoringBefore(texts, at, voice.sport);
    const wait = !waiting.final && byNumberOnly(row);
    for (const id of ids) {
      const opening: Opening = { id, scoring, namesakes: ids.filter((other) => other !== id), ...(again ? { again: row } : {}) };
      if (wait && !open.has(id) && !upBefore.has(id)) held.set(id, { ...opening, said: { connection: waiting.connection, at: numberStart(words, row, at) } });
      else {
        held.delete(id);
        open.set(id, opening);
      }
    }
  }

  // Never opened, so never closed: a held player the settled words dropped.
  const neverUp = new Set([...wasHeld].filter((id) => !open.has(id)));
  const leaving = [...new Set([...waiting.deferred, ...(outcome.display ? shown : [])])].filter((id) => !now.includes(id) && !neverUp.has(id) && !held.has(id));
  const close = held.size > 0 ? [] : leaving;
  const deferred = held.size > 0 ? leaving : [];

  // The matcher's order: its newest last.
  const ordered = [...open.values()].sort((a, b) => now.indexOf(b.id) - now.indexOf(a.id));
  return { open: ordered, close, shown: now, held: [...held.values()], deferred };
}

/**
 * What a close key does (Jed, Dec 3: Esc and X the newest tile, 2 and 3 the
 * second and third newest). `open` is the board's open players, newest first;
 * `voiceOpened` the players the voice step opened and who opened with them
 * (an entry goes when the tile closes). Null when there's no tile in that
 * place: the key does nothing. `wrong` is the matcher's slot to take back,
 * only for a tile the voice step opened alone: a tapped tile, or one of a
 * shared-name pair, just closes.
 */
export function keyClose(
  open: readonly string[],
  slot: number,
  shown: readonly string[],
  voiceOpened: ReadonlyMap<string, readonly string[]>,
): { id: string; wrong: number | null } | null {
  const id = open[slot];
  if (id === undefined) return null;
  const others = voiceOpened.get(id);
  const at = shown.indexOf(id);
  return { id, wrong: others !== undefined && others.length === 0 && at >= 0 ? at : null };
}

/**
 * Two × presses on the same player, when they opened with a namesake, are the
 * announcer saying "not this one" (Jed, Dec 3): it's the same as picking the
 * namesake in Create Game. Counts the press, and returns who opens from now
 * on when this press makes the pick, else null.
 */
export function pressX(counts: Map<string, number>, id: string, namesakes: readonly string[]): string[] | null {
  if (namesakes.length === 0) return null;
  const pressed = (counts.get(id) ?? 0) + 1;
  if (pressed < 2) {
    counts.set(id, pressed);
    return null;
  }
  counts.delete(id);
  return [...namesakes];
}

/** The players who open on a shared last name alone, after a pick: the group's others drop out. */
export function withPick(picks: ReadonlySet<string>, keep: readonly string[], group: readonly string[]): Set<string> {
  const next = new Set([...picks].filter((id) => !group.includes(id)));
  for (const id of keep) next.add(id);
  return next;
}

/** "Not hearing anything" (SPEC): no words for this long with the mic listening. */
export const NOT_HEARING_AFTER_MS = 75_000;

/** Should the notice show? `since` is when listening began; `lastWords` when words last came through (0 for never). */
export function notHearing(now: number, since: number, lastWords: number): boolean {
  return now - Math.max(since, lastWords) >= NOT_HEARING_AFTER_MS;
}
