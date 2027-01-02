import type { DeepgramResults, DeepgramWord } from "@/lib/deepgram/config";
import type { RailStory } from "@/lib/storylines/types";
import { readClues, saysClues, stem, type Clues, type Said } from "./clues";
import { storyKey, type Item } from "./items";
import { doubted, partsOf, readMarks, type Marks, type Part } from "./marks";
import { readMentions, type Mention } from "./mentions";
import { buildNames, namesIn, type Named, type NamedGame, type Names } from "./names";
import { conceptsSaid, USUAL, type Form } from "./stats";
import { meansNumber, meansParts, meansRate } from "./values";
import { readWords, type Word } from "./words";

// =============================================================================
// Gray out when said (Jed, Jan 1): which storylines, stats and facts the
// announcer just said. buildListening makes everything to listen for, before
// the mic turns on and again when the board's info changes. A listener then
// hears each settled result and answers with the names (items.ts) of what was
// said: synchronous, no storage, no network, no AI (TECH_RULES rule 1).
//
// A wrong gray is worse than a missed one, so every rule here says no when it
// isn't sure. The words live in a short window in memory (one sentence can
// come in several results) and are never kept, logged or sent.
// =============================================================================

type Side = "home" | "away";
type Stat = { key: string; span: string; concept: string; form: Form; value: string };
type Told = { key: string; clues: Clues; not: boolean; others: string[]; visitor?: boolean };
type Story = Told & { side: Side | "both"; playerId: string | null };

export interface Listening {
  sport: string;
  names: Names;
  stats: ReadonlyMap<string, Stat[]>;
  facts: ReadonlyMap<string, Told[]>;
  team: Record<Side, { key: string; label: string; value: string }[]>;
  notes: (Told & { side: Side })[];
  stories: Story[];
  /** Stats on a side board's leader line: shown whether the player's tile is open or not. */
  leaders: ReadonlySet<string>;
}

/** The team stats voice knows how each is said. Any other (an uploaded board's "Total yards") is left to clicks. */
const TEAM = new Set(["ppg", "allowed", "gf", "ga", "runs", "league", "streak", "home", "road"]);

export function buildListening(game: NamedGame, items: readonly Item[], rail: readonly RailStory[], leaders: ReadonlySet<string> = new Set()): Listening {
  const names = buildNames(game);
  const stats = new Map<string, Stat[]>();
  const facts = new Map<string, Told[]>();
  const team: Listening["team"] = { home: [], away: [] };
  const notes: Listening["notes"] = [];
  const told = (key: string, text: string, self: string | null): Told | null => {
    const clues = readClues(text, game.sport, names.words);
    if (!clues) return null;
    const said = readWords(text.split(/\s+/)).map((word) => word.text);
    const mine = self ? (names.lastOf.get(self) ?? []) : [];
    const others = [...names.lastOf].flatMap(([id, last]) =>
      id !== self && last.every((word) => word && said.includes(word)) && last.join() !== mine.join() ? [id] : [],
    );
    return { key, clues, not: readMarks(readWords(text.split(/\s+/)), 0, said.length).not, others };
  };
  for (const { key, value } of items) {
    const [kind, who, ...rest] = key.split("|");
    if (kind === "stat" && rest.length === 3) {
      const [span, concept, form] = rest;
      const own = stats.get(who) ?? [];
      if (!own.some((stat) => stat.key === key)) stats.set(who, [...own, { key, span, concept, form: form as Form, value }]);
    } else if (kind === "fact") {
      const fact = told(key, leading(value), who);
      if (fact) facts.set(who, [...(facts.get(who) ?? []), fact]);
    } else if (kind === "team" && (who === "home" || who === "away")) {
      const label = rest.join("|");
      if (TEAM.has(label)) team[who].push({ key, label, value });
    } else if (kind === "note" && (who === "home" || who === "away")) {
      const note = told(key, leading(value), null);
      if (note) notes.push({ ...note, side: who });
    }
  }
  const stories = rail.flatMap((story): Story[] => {
    const read = told(storyKey(story.key), story.headline, story.playerId);
    return read ? [{ ...read, side: story.side, playerId: story.playerId, visitor: story.side === "away" }] : [];
  });
  return { sport: game.sport, names, stats, facts, team, notes, stories, leaders };
}

/** A fact's first part is its main one: "Three-year starter, 24-6 as the starter". A height and weight isn't one. */
function leading(text: string): string {
  const parts = text.split(/(?<=\D)[,;.](?=\s)|(?<=\d)[;.](?=\s)/).map((part) => part.trim());
  const main = parts.find((part) => part && !/^\d'?-?\d{0,2}"?(,?\s*\d{2,3}(\s*(lbs?|pounds))?)?$/.test(part));
  return main ?? text;
}

// -----------------------------------------------------------------------------
// Hearing
// -----------------------------------------------------------------------------

/** TUNING, in seconds: a pause this long ends a sentence. */
const PAUSE = 1.2;
/** TUNING, in seconds: how much talk is kept in memory. */
const WINDOW = 15;
/** TUNING, in ms: words that began this soon after a click that brought something back may still be from before it. */
const MARGIN = 1_000;

/** What the board looks like as the words are heard. */
export interface Board {
  /** The open tiles' players. */
  open: readonly string[];
  /** Who opens when a shared last name is said alone (Create Game's picks, two × presses). */
  picks: ReadonlySet<string>;
}

export interface Listener {
  /** One settled result. Answers with the names of what these words finished saying. `now`: when it came, in ms. */
  hear(listening: Listening, results: DeepgramResults, connectionId: number, board: Board, now: number): string[];
  /** A click brought this back: words said before now never gray it again. */
  broughtBack(key: string, now: number): void;
}

type Heard = DeepgramWord & { last?: boolean };
type Hit = { key: string; from: number; to: number };

export function createListener(): Listener {
  let connection: number | null = null;
  let words: Heard[] = [];
  /** When this connection's time zero was, as near as its results say. */
  let zero = Infinity;
  /** The last player named before the words in the window, and since. */
  let last: string[] = [];
  let fired = new Map<string, { from: number; to: number }[]>();
  const back = new Map<string, number>();

  return {
    hear(listening, results, connectionId, board, now) {
      if (connection !== connectionId) {
        connection = connectionId;
        // Whoever was named just before it dropped is still who "he" is.
        last = lastNamed(namesIn(words, listening.names)) ?? last;
        words = [];
        zero = Infinity;
        fired = new Map();
      }
      zero = Math.min(zero, now - (results.start + results.duration) * 1000);
      const said = results.channel.alternatives[0]?.words ?? [];
      // Sent again or revised: the new words take the old ones' place.
      words = [...words.filter((w) => w.start < results.start - 0.01), ...said];
      const end = words.at(-1)?.end ?? 0;
      const kept = words.findIndex((w) => w.end > end - WINDOW);
      if (kept > 0) {
        const gone = lastNamed(namesIn(words.slice(0, kept), listening.names));
        if (gone) last = gone;
        words = words.slice(kept);
      }
      if (!said.length) return [];

      const out: string[] = [];
      let before = last;
      for (const sentence of sentences(words)) {
        const named = namesIn(sentence, listening.names);
        for (const hit of readSentence(listening, sentence, named, before, board, (key) => {
          const at = back.get(key);
          return at === undefined ? 0 : (at + MARGIN - zero) / 1000;
        })) {
          const from = sentence[hit.from].start;
          const to = sentence[hit.to].end;
          // One saying grays once, however many results it's read in.
          const had = fired.get(hit.key) ?? [];
          if (had.some((h) => from < h.to && h.from < to)) continue;
          fired.set(hit.key, [...had.slice(-3), { from, to }]);
          out.push(hit.key);
        }
        before = lastNamed(named) ?? before;
      }
      return [...new Set(out)];
    },
    broughtBack(key, now) {
      back.set(key, now);
    },
  };
}

const lastNamed = (named: readonly Named[]): string[] | null => {
  const found = named.findLast((n) => "players" in n && !n.object);
  return found && "players" in found ? found.players : null;
};

function sentences(words: readonly Heard[]): Heard[][] {
  const out: Heard[][] = [];
  words.forEach((word, i) => {
    if (i === 0 || word.start - words[i - 1].end > PAUSE) out.push([]);
    out.at(-1)!.push(word);
  });
  return out;
}

/** Everything a sentence says. `since`: for one a click brought back, when words start to count again, in this connection's seconds. */
function readSentence(
  listening: Listening,
  sentence: readonly Heard[],
  namedAt: readonly Named[],
  before: readonly string[],
  board: Board,
  since: (key: string) => number,
): Hit[] {
  const words = readWords(sentence.map((w) => w.word));
  if (!words.length) return [];
  const mentions = readMentions(words);
  // Names are found in Deepgram's words, and everything else in ours: "castillo's" is one of each, "he's" two.
  const place = (at: number, end: boolean) =>
    end
      ? words.findLastIndex((w) => w.at <= at)
      : Math.max(
          0,
          words.findIndex((w) => w.at >= at),
        );
  const named = namedAt.map((n) => ({ ...n, from: place(n.from, false), to: place(n.to, true) }));
  const subjects = named.filter((n) => !n.object);
  const parts = partsOf(words, mentions, new Set(subjects.map((n) => n.from)));
  const context: Context = { listening, words, mentions, named, subjects, parts, before, board };
  const late = (key: string, from: number) => sentence[words[from].at].start >= since(key);
  const spread = (from: number, to: number) => ({ from: words[from].at, to: words[to].at });

  const hits: Hit[] = [];
  for (const mention of mentions) {
    for (const hit of statsSaid(context, mention)) if (late(hit, mention.from)) hits.push({ key: hit, ...spread(mention.from, mention.to) });
  }
  const first = (key: string) => words.findIndex((w) => sentence[w.at].start >= since(key));
  for (const { told, ranges } of storiesIn(context)) {
    if (first(told.key) < 0) continue;
    for (const range of ranges) {
      // Said twice in one stretch of talk is two sayings: the first may have been clicked back on a partner's board since.
      let start = Math.max(range.from, first(told.key));
      for (let said: Said | null; (said = saysClues(told.clues, words, mentions, listening.sport, start, range.to)); start = said.to + 1)
        if (current(context, said, told)) hits.push({ key: told.key, ...spread(said.from, said.to) });
    }
  }
  return hits;
}

type Context = {
  listening: Listening;
  words: readonly Word[];
  mentions: readonly Mention[];
  named: readonly Named[];
  subjects: readonly Named[];
  parts: readonly Part[];
  before: readonly string[];
  board: Board;
};

/** One player, when it's clear which: of two with a last name, the one picked to open, or the only one open. */
function whichOne(ids: readonly string[], board: Board): string | null {
  if (ids.length === 1) return ids[0];
  const picked = ids.filter((id) => board.picks.has(id));
  if (picked.length === 1) return picked[0];
  const open = ids.filter((id) => board.open.includes(id));
  return open.length === 1 ? open[0] : null;
}

/** About tonight, another year, or what might be: not this storyline. */
function current({ words, parts }: Context, said: { from: number; to: number }, told: Told): boolean {
  const own = parts.filter((part) => part.to >= said.from && part.from <= said.to);
  const marks = readMarks(words, own[0].from, own.at(-1)!.to);
  // "In this building" isn't the visitors' home.
  if (told.visitor && words.slice(said.from, said.to + 1).some((word) => word.text === "thisbuilding")) return false;
  // A storyline about 2022 is said with its year.
  const itsYear = told.clues.words.some((word) => /^(19|20)\d\d$/.test(word) && words.slice(own[0].from, own.at(-1)!.to + 1).some((w) => w.digits === word));
  return !marks.tonight && (told.not || itsYear || (!marks.not && !doubted(words, said.from, said.to, told.clues.needs.includes("need"))));
}

/** Words that join one thing said to the next. */
const JOINS = /^(and|but|while|because|since|so|though|although|then)$/;

/** The storylines, facts and team notes a sentence could be saying, each with the stretches that are about its own player or team. */
function storiesIn({ listening, words, mentions, named, subjects, before, board }: Context): { told: Told; ranges: Part[] }[] {
  const end = words.length - 1;
  const inNumber = (i: number) => mentions.some((m) => i >= m.from && i <= m.to);
  /** From the last thing said about somebody else to the next, around a name at `at`. */
  const around = (at: number, others: readonly Named[]): Part => {
    const other = others.findLast((o) => o.to < at);
    const start = other ? other.to + 1 : 0;
    let joint = -1;
    for (let i = start; i < at; i++) if (JOINS.test(words[i].text) && !inNumber(i)) joint = i;
    // "Cedar Falls is unbeaten at home and Iron Range has to go there": what came before "and" had its own subject.
    const does = joint < 0 ? -1 : words.findIndex((w, i) => i > start && i < joint && /^(is|was|has|had|have|are|were|won|lost)$/.test(w.text));
    const owned = does > 0 && !/^(he|she|they|it|that|who|we|you|i|there|this|these|those|which)$/.test(words[does - 1].text);
    let from = owned ? joint + 1 : start;
    // After somebody else, the words up to this name are still theirs: "Hilltop has won 7 straight and they host Westview".
    if (other) from = joint >= 0 ? joint + 1 : /^(for|by|from|of)$/.test(words[at - 1].text) ? start : at;
    return { from, to: Math.min(end, ...others.filter((o) => o.from > at).map((o) => o.from - 1)) };
  };
  const about = (playerId: string, told: Told, needsOpen: boolean): Part[] => {
    const open = board.open.includes(playerId);
    const others = subjects
      .filter((n) => !(n.kin && told.clues.words.includes(stem(n.kin))))
      .filter((n) => !("players" in n) || (!n.players.includes(playerId) && !n.players.some((id) => told.others.includes(id))));
    const mine = named.filter((n) => "players" in n && n.players.includes(playerId) && whichOne(n.players, board) === playerId);
    if (mine.length) return needsOpen && !open ? [] : mine.map((n) => around(n.from, others));
    // "He", "she" or nobody: the last player named, while their tile is open.
    if (!open || whichOne(before, board) !== playerId || !before.includes(playerId)) return [];
    const first = others[0]?.from ?? end + 1;
    return first > 0 ? [{ from: 0, to: first - 1 }] : [];
  };
  const aboutTeam = (side: Side | "both", told: Told): Part[] => {
    const mine = named.filter((n) => "side" in n && (side === "both" || (n.side === side && !n.foe)));
    const others = subjects
      .filter((n) => !(n.kin && told.clues.words.includes(stem(n.kin))))
      .filter((n) => "players" in n || (side !== "both" && n.side !== side));
    return mine.map((n) => around(n.from, others));
  };
  const out: { told: Told; ranges: Part[] }[] = [];
  for (const story of listening.stories) out.push({ told: story, ranges: story.playerId ? about(story.playerId, story, false) : aboutTeam(story.side, story) });
  for (const note of listening.notes) out.push({ told: note, ranges: aboutTeam(note.side, note) });
  for (const id of board.open) for (const fact of listening.facts.get(id) ?? []) out.push({ told: fact, ranges: about(id, fact, true) });
  return out.filter(({ ranges }) => ranges.length > 0);
}

/** The stats one number says, and a storyline whose main point is one of them (Jed, Jan 1). */
function statsSaid(context: Context, mention: Mention): string[] {
  const { words, subjects, parts, before, board } = context;
  if (mention.kind === "ordinal" || mention.kind === "junk") return [];
  const at = parts.findIndex((p) => mention.from >= p.from && mention.from <= p.to);
  const part = parts[at];
  const marks = readMarks(words, part.from, part.to);
  if (marks.tonight || marks.not || doubted(words, mention.from, mention.to)) return [];
  // "They were 7 and 0": not any more.
  const verb = words.slice(part.from, mention.from).map((w) => w.text);
  if (!marks.lastGame && marks.lastN === null && /\b(was|were)( (at|averaging|batting|hitting|shooting|scoring|sitting at))?$/.test(verb.join(" "))) return [];
  // "37 points on the season and he's a plus 21": still the season.
  const joined = parts[at - 1] && /^(he|she|they)$/.test(words[part.from].text) && words[part.from - 1].text === "and";
  if (joined && !marks.average && !marks.lastGame && marks.lastN === null && readMarks(words, parts[at - 1].from, parts[at - 1].to).season) marks.season = true;

  // "Look out for Westview, they give up 45.6 a game": "they" are the last team named, however it was.
  const they = words.slice(part.from, mention.from).some((w) => w.text === "they");
  const team = they ? context.named.findLast((n) => n.to < mention.from) : undefined;
  // "The Wolves lead 17 to 12, he's averaging 17 a game": "he" is the last player named, whatever team was since.
  const he = words.findLastIndex((w, i) => i >= part.from && i < mention.from && /^(he|she)$/.test(w.text));
  const last = subjects.findLast((n) => n.to < mention.from);
  const ahead = team && "side" in team ? team : last && "side" in last && last.to < he ? subjects.findLast((n) => "players" in n && n.to < he) : last;
  // "12 stolen bases for Jackson", "17 a game, Marcus Bell": a name right after, when nobody was named before it.
  const next = parts[at + 1];
  const after =
    // "She averages 8 digs a match for the Herons": hers, and not the Herons'.
    ahead || he >= 0
      ? undefined
      : (context.named.find((n) => n.from > mention.to && n.from <= part.to && (!n.object || "side" in n)) ??
        subjects.find((n) => next && n.from >= next.from && n.from <= next.from + 1));
  const who = ahead ?? after;
  if (who && "side" in who) return teamSaid(context, mention, part, marks, who.side);
  const id = whichOne(who ? who.players : before, board);
  if (!id) return [];
  // "Nguyen and Alvarez are tied for the lead with 6 apiece": both of theirs.
  const beside = ahead && words[ahead.from - 1]?.text === "and" ? subjects.find((n) => n.to === ahead.from - 2) : undefined;
  const both =
    beside && "players" in beside && words.slice(part.from, part.to + 1).some((w) => /^(apiece|each|both|tied)$/.test(w.text))
      ? whichOne(beside.players, board)
      : null;
  return [id, ...(both && both !== id ? [both] : [])].flatMap((one) => ofPlayer(context, mention, part, marks, one, Boolean(who)));
}

function ofPlayer(context: Context, mention: Mention, part: Part, marks: Marks, id: string, named: boolean): string[] {
  const { listening, board } = context;
  const open = board.open.includes(id);
  if (!open && !named) return [];

  const hits = playerSaid(context, mention, part, marks, id).filter((stat) => open || listening.leaders.has(stat.key));
  const same = (stat: Stat) =>
    listening.stories
      .filter((s) => s.playerId === id && s.clues.stat && s.clues.stat.value === stat.value && s.clues.stat.unit === UNIT_OF[stat.concept])
      .map((s) => s.key);
  // The same words can't be two different stats: which one was meant isn't clear.
  return mention.kind === "count" && new Set(hits.map((stat) => stat.concept)).size > 1 ? [] : hits.flatMap((stat) => [stat.key, ...same(stat)]);
}

/** What a stat counts, as the storylines name it (mentions.ts). */
const UNIT_OF: Record<string, string> = {
  pts: "points",
  reb: "rebounds",
  ast: "assists",
  stl: "steals",
  blk: "blocks",
  kills: "kills",
  digs: "digs",
  aces: "aces",
  goals: "goals",
  saves: "saves",
  so: "shutouts",
  "bat.hr": "homers",
  "bat.rbi": "rbi",
  "bat.h": "hits",
  "bat.sb": "steals",
  "bat.r": "runs",
  "pitch.k": "strikeouts",
  "pass.yds": "yards",
  "rush.yds": "yards",
  "rec.yds": "yards",
  "pass.td": "touchdowns",
  "rush.td": "touchdowns",
  "rec.td": "touchdowns",
  "rec.rec": "catches",
  "def.tkl": "tackles",
  "def.sck": "sacks",
  "def.tfl": "tfl",
  "def.int": "interceptions",
};

const AVERAGED = new Set(["basketball", "volleyball"]);
const NOTHING_ELSE = /^(a|an|per|each|every|on|this|over|in|last|coming|for|and|at|entering|is|so|while|but|from|he|she|they)$/;

function playerSaid({ listening, words, mentions }: Context, mention: Mention, part: Part, marks: Marks, id: string): Stat[] {
  const { sport } = listening;
  if (marks.career) return [];
  const own = listening.stats.get(id) ?? [];
  const text = (i: number) => words[i]?.text ?? "";
  const says = (pattern: RegExp) => words.slice(part.from, part.to + 1).some((w) => pattern.test(w.text));

  // Which row the words are about.
  const span = marks.lastN !== null ? `last${marks.lastN}` : marks.lastGame ? "lastgame" : "season";
  const perSet = words.slice(part.from, part.to + 1).some((w, i) => /^sets?$/.test(w.text) && /^(a|per|each)$/.test(text(part.from + i - 1)));
  const inRow = own.filter((stat) => stat.span === span);

  if (mention.kind === "record") {
    if (sport === "basketball" && marks.average && mention.parts!.length === 2) {
      // "Averaging 18 and 9": points and rebounds, and only when both are right.
      const made = ["pts", "reb"].map((concept, i) =>
        inRow.find(
          (stat) =>
            stat.concept === concept &&
            stat.form === "avg" &&
            meansNumber({ ...mention, kind: "count", value: mention.parts![i], digits: String(mention.parts![i]) }, stat.value),
        ),
      );
      return made.every((stat): stat is Stat => stat !== undefined) ? made : [];
    }
    return marks.season && !says(/^(count|ball|balls|strikes?)$/)
      ? inRow.filter((stat) => (stat.concept === "pitch.wl" || stat.concept === "wl") && meansParts(mention, stat.value))
      : [];
  }
  if (mention.kind === "of") {
    if (!marks.season) return [];
    const concept = says(/^(fieldgoal|kicks|kicking)$/) ? "kick.fg" : says(/^(complet\w*|pass\w*|throwing|thrown)$/) ? "pass.ca" : null;
    return inRow.filter((stat) => stat.concept === concept && meansParts(mention, stat.value));
  }
  if (mention.kind !== "count") return [];

  let { concepts } = conceptsSaid(words, mentions, part.from, part.to, mention, sport);
  if (!concepts.length && USUAL[sport] && !mention.unit && !mention.percent && (marks.average || marks.lastGame || marks.lastN !== null)) {
    const next = text(mention.to + 1);
    if (!next || NOTHING_ELSE.test(next)) concepts = [USUAL[sport]];
  }
  if (perSet) concepts = concepts.map((concept) => `${concept}.set`);

  const decimal = /\./.test(mention.digits);
  return inRow.filter((stat) => {
    if (!concepts.includes(stat.concept)) return false;
    // A rate has its own wording ("batting .312"). "Shooting 45 percent" needs the percent said.
    if (stat.form === "rate") return (!/^(fgp|tpp|ftp)$/.test(stat.concept) || mention.percent) && meansRate(mention, stat.value);
    if (span === "season") {
      // Nobody has 16.9 points tonight: a decimal is an average by itself.
      if (stat.form === "avg" ? !marks.average && !decimal : !marks.season || marks.average) return false;
    } else if (span !== "lastgame" && AVERAGED.has(sport) && !marks.average && !says(/^at$/)) return false;
    // "Plus 19" and "minus 19" are two numbers.
    if (stat.concept === "pm" && stat.value.startsWith("-") !== (text(mention.from - 1) === "minus")) return false;
    return !mention.percent && meansNumber(mention, stat.concept === "pm" ? stat.value.replace("-", "") : stat.value);
  });
}

const ALLOWS = /^(allow\w*|surrender\w*|hold|holds|holding|held|opponents|defense)$/;

/** A team's own numbers: its school or mascot was said (Jed, Jan 1). */
function teamSaid({ listening, words }: Context, mention: Mention, part: Part, marks: Marks, side: Side): string[] {
  const said = words.slice(part.from, part.to + 1).map((w) => w.text);
  const says = (pattern: RegExp) => said.some((word) => pattern.test(word));
  // "Scoring 61.5 a game and allowing 48.5": each number goes with the word before it, and one with none before it with any after.
  const gives = (word: string, i: number) => ALLOWS.test(word) || (/^(give|gives|giving|gave|given)$/.test(word) && said[i + 1] === "up");
  const makes = (word: string) => /^(scoring|scores|score|averaging|averages|average|put|puts|putting)$/.test(word);
  const own = said.slice(0, mention.from - part.from);
  const allows = own.some((word, i) => gives(word, i) || makes(word)) ? own.findLastIndex(gives) > own.findLastIndex(makes) : said.some(gives);
  // No score has a decimal in it, so one is an average by itself.
  const average = marks.average || /\./.test(mention.digits);
  const scores = says(/^(scoring|averaging|average|averages|score|scores)$/) || said.some((word, i) => /^put(s|ting)?$/.test(word) && said[i + 1] === "up");
  const counts = (unit: string) => mention.kind === "count" && !mention.percent && average && (mention.unit === unit || (mention.unit === null && scores));
  return listening.team[side]
    .filter(({ label, value }) => {
      switch (label) {
        case "ppg":
        case "gf":
        case "runs":
          return !allows && marks.lastN === null && counts({ ppg: "points", gf: "goals", runs: "runs" }[label]) && meansNumber(mention, value);
        case "allowed":
        case "ga":
          return (
            allows &&
            mention.kind === "count" &&
            !mention.percent &&
            marks.lastN === null &&
            average &&
            /^(points|goals|runs)$/.test(mention.unit ?? "points") &&
            meansNumber(mention, value)
          );
        case "league":
          return mention.kind === "record" && says(/^(league|conference)$/) && meansParts(mention, value);
        case "home":
          return mention.kind === "record" && says(/^home$/) && meansParts(mention, value);
        case "road":
          return mention.kind === "record" && says(/^(road|away)$/) && meansParts(mention, value);
        case "streak": {
          // "6 wins in a row since that loss": what the streak counts says which it is.
          const won = mention.unit === "wins" || (mention.unit !== "losses" && says(/^(won|wins?|winners?|winning)$/));
          const lost = mention.unit === "losses" || (mention.unit !== "wins" && says(/^(lost|loss(es)?|losing|dropped)$/));
          const games = mention.unit === null || mention.unit === "games" || mention.unit === "wins" || mention.unit === "losses";
          return mention.kind === "streak" && games && won !== lost && value === `${won ? "W" : "L"}${mention.value}`;
        }
        default:
          return false;
      }
    })
    .map(({ key }) => key);
}
