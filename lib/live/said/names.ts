import type { DeepgramWord } from "@/lib/deepgram/config";
import { buildTeamCues } from "@/lib/game/teamCues";
import { onlyGameWords } from "@/lib/live/gameWords";
import type { LiveTeam } from "@/lib/live/board";
import type { VoicePlayer } from "@/lib/live/voice";
import { compileWatchlist, normalizeWord, scanWords, type CompiledEntry } from "@/lib/matching/matcher";
import { FirstNames } from "@/lib/matching/stars";
import { buildGameWatchlist, buildJerseyIndex, jerseyKey } from "@/lib/rosters/buildWatchlist";

// =============================================================================
// Who a sentence is about: the players and teams named in it, in order. The
// matcher (lib/matching, used as it is) finds the names with its own scoring;
// this only keeps where each one was said, which its tiles don't need to know.
// =============================================================================

/**
 * `object`: said as somebody else's ("against Hilltop", "leads the Wolves"), so what follows isn't about them.
 * `foe`: only who somebody else plays ("they host Westview"), so nothing in the sentence is.
 * `kin`: somebody of a player's, and not the player ("Okafor's brother").
 */
export type Named = { from: number; to: number; object: boolean; foe?: boolean; kin?: string } & ({ players: string[] } | { side: "home" | "away" });

export type Names = {
  entries: CompiledEntry[];
  idsOf: ReadonlyMap<string, string[]>;
  idOfKey: ReadonlyMap<string, string>;
  first: FirstNames;
  /** Who wears a number: "number 23" names them as their name would. */
  wearing: ReadonlyMap<string, string[]>;
  cues: { words: string[]; side: "home" | "away" }[];
  /** Everybody else these two have played or will: "Bonita was unbeaten at home" is about neither team here. */
  rivals: string[][];
  /** Every word of every name, for reading the storylines: a name isn't one of their main facts. */
  words: ReadonlySet<string>;
  /** A player's last name, as heard: to know a storyline names somebody else. */
  lastOf: ReadonlyMap<string, string[]>;
};

/** The two teams, and everybody on them voice can open. */
export type NamedGame = { sport: string; home: LiveTeam; away: LiveTeam; voice: { home: VoicePlayer[]; away: VoicePlayer[] } };

export function buildNames(game: NamedGame): Names {
  const asGame = (p: VoicePlayer) => ({ ...p });
  const { entries } = buildGameWatchlist(game.voice.home.map(asGame), game.voice.away.map(asGame));
  const index = buildJerseyIndex(entries);
  const idOfKey = new Map<string, string>();
  for (const [key, slot] of index.byKey) if (slot.player.rosterId) idOfKey.set(key, slot.player.rosterId);
  const wearing = new Map<string, string[]>();
  for (const p of [...game.voice.home, ...game.voice.away]) {
    const number = jerseyKey(p.jersey);
    if (number) wearing.set(number, [...(wearing.get(number) ?? []), p.rosterId]);
  }
  const idsOf = new Map(entries.map((entry) => [entry.name, (entry.players ?? []).flatMap((p) => (p.rosterId ? [p.rosterId] : []))]));
  const teams = { home: game.home, away: game.away };
  const cues = buildTeamCues(
    { school: teams.home.school, mascot: teams.home.mascot || null, wearing: null },
    { school: teams.away.school, mascot: teams.away.mascot || null, wearing: null },
  ).map((cue) => ({ words: cue.words, side: cue.side === "H" ? ("home" as const) : ("away" as const) }));
  const own = new Set([teams.home, teams.away].flatMap((team) => [team.school, team.mascot].map((name) => name.toLowerCase())));
  const rivals = [...new Set([teams.home, teams.away].flatMap((team) => team.results.map((game) => game.opponent)))]
    .filter((name) => name && !own.has(name.toLowerCase()))
    .map((name) =>
      name
        .split(/[\s-]+/)
        .map(normalizeWord)
        .filter(Boolean),
    );
  const words = new Set<string>();
  const add = (text: string | null) => {
    for (const word of (text ?? "").split(/[\s-]+/)) if (normalizeWord(word)) words.add(normalizeWord(word));
  };
  const lastOf = new Map<string, string[]>();
  for (const p of [...game.voice.home, ...game.voice.away]) {
    add(p.first_name);
    add(p.last_name);
    lastOf.set(p.rosterId, p.last_name.split(/[\s-]+/).map(normalizeWord));
  }
  for (const team of [teams.home, teams.away]) {
    add(team.school);
    add(team.mascot);
    // "Cougar" is said of a player of the Cougars.
    for (const word of team.mascot.split(/\s+/)) words.add(normalizeWord(word).replace(/s$/, ""));
  }
  return { entries: compileWatchlist(entries), idsOf, idOfKey, first: new FirstNames(index), wearing, cues, rivals, words, lastOf };
}

const OBJECT = /^(against|versus|vs|over|past|off|like|guarding|guards|defending)$/;
/** "The first Central player", "a Westview record": the team only says which. */
const TEAM_NOUN = /^(player|record|history|school|athlete|program|uniform|bench|fans?|coach|defense|basket|goal|net|defenders?|zone|territory|side)$/;
/** Somebody else's team is who a clause is about only when it does something: "Bonita was unbeaten at home". */
const DOES = /^(is|was|has|had|are|were|won|lost|went|gives?|scores?|scored|averages?|averaged|allows?|allowed|leads?|comes?|came)$/;
const TEAM_OBJECT = /^(against|versus|vs|over|past|off|for|from|by|leads|leading|led|lead|on|to|of|with|beat|beats|at|tops)$/;

const FOE =
  /^(against|versus|vs|past|beat|beats|beating|tops|topped|snapped|snaps|ended|visits?|visiting|hosts?|hosting|plays?|playing|faces?|facing|gets?|getting|meets?|meeting|sees?)$/;
const KIN = /^(brothers?|sisters?|twin|cousins?|dad|father|mom|mother|son|daughter|uncle|aunt|coach|teammates?|backup|replacement|counterpart)$/;

/** Everybody named in these words, in order. Synchronous: run on settled words, after the board has painted. */
export function namesIn(said: readonly DeepgramWord[], names: Names): Named[] {
  const texts = said.map((w) => normalizeWord(w.word));
  const found: Named[] = [];
  for (const match of scanWords([...said], names.entries).matches) {
    // "quarter" heard for Carter: the board doesn't open them either (lib/live/gameWords.ts).
    if (match.score < 1 && onlyGameWords(match.word)) continue;
    const ids = names.idsOf.get(match.name) ?? [];
    if (!ids.length) continue;
    const narrowed = ids.length > 1 && match.firstIndex > 0 ? names.first.match(match.name, said[match.firstIndex - 1].word, ids.length) : null;
    const players = narrowed ? narrowed.flatMap((key) => names.idOfKey.get(key) ?? []) : ids;
    found.push({ from: match.firstIndex, to: match.lastIndex, object: OBJECT.test(texts[match.firstIndex - 1] ?? ""), players });
  }
  for (let i = 1; i < texts.length; i++) {
    const players = texts[i - 1] === "number" ? names.wearing.get(texts[i]) : undefined;
    if (players && !found.some((n) => Math.abs(n.from - i) <= 2)) found.push({ from: i - 1, to: i, object: OBJECT.test(texts[i - 2] ?? ""), players });
  }
  for (let i = 0; i < texts.length; i++) {
    const cue = names.cues.find(({ words }) => words.every((word, k) => texts[i + k] === word));
    if (!cue) continue;
    const to = i + cue.words.length - 1;
    if (found.some((n) => i <= n.to && n.from <= to)) continue;
    const before = /^(the|these|those|this|our)$/.test(texts[i - 1] ?? "") ? texts[i - 2] : texts[i - 1];
    // "A tough place to play, Summit is 9 and 1 at home": not who somebody plays.
    const foe = FOE.test(before ?? "") && !(before === "play" && texts.slice(Math.max(0, i - 4), i).includes("place"));
    found.push({ from: i, to, object: TEAM_OBJECT.test(before ?? "") || TEAM_NOUN.test(texts[to + 1] ?? "") || foe, foe, side: cue.side });
    i = to;
  }
  for (const rival of names.rivals) {
    for (let i = 0; i + rival.length < texts.length; i++) {
      const to = i + rival.length - 1;
      const owns = /['’]s$/.test(said[to].word);
      const same = rival.every(
        (word, k) => texts[i + k] === word || (k === rival.length - 1 && owns && said[to].word.toLowerCase().replace(/['’]s$/, "") === word),
      );
      if (!same || !(owns || DOES.test(texts[to + 1])) || found.some((n) => i <= n.to && n.from <= to)) continue;
      found.push({ from: i, to, object: false, players: [] });
    }
  }
  // "Okafor's brother had 8 straight", "his sister averaged 18": theirs, and not the player's.
  texts.forEach((text, i) => {
    if (
      KIN.test(text) &&
      (/^(his|her|their)$/.test(texts[i - 1] ?? "") ||
        /['’]s$/.test(said[i - 1]?.word ?? "") ||
        /^(older|younger|big|little|twin)$/.test(texts[i - 1] ?? "")) &&
      !found.some((n) => n.from <= i && i <= n.to)
    )
      found.push({ from: i, to: i, object: false, players: [], kin: text });
  });
  return found.sort((a, b) => a.from - b.from);
}
