import { fakeGame } from "@/app/dev/styleguide/fakeGames";
import type { DeepgramResults } from "@/lib/deepgram/config";
import { itemsOf, leaderKeys, type Item } from "@/lib/live/said/items";
import { buildListening, createListener, type Board } from "@/lib/live/said/listen";
import { normalizeWord } from "@/lib/matching/matcher";
import type { VoicePlayer } from "@/lib/live/voice";
import { spokenForms } from "@/lib/rosters/spokenForms";
import type { LivePlayer, LiveTeam } from "@/lib/live/board";
import type { LiveGame } from "@/lib/server/repo/live";
import type { FakeSport } from "@/app/dev/styleguide/fakeGames";
import type { Line } from "./types";

// Plays spoken lines to the listener the way the live screen does: each name opens its tile, three stay open.

/** The made-up game, with everybody on it listened for, as a real one has. `twins`: the away team's second player shares the first's last name. */
export function heardGame(sport: FakeSport, twins = false): LiveGame {
  const made = fakeGame(sport);
  const away: LiveTeam = twins
    ? { ...made.away, players: made.away.players.map((p, i) => (i === 1 ? { ...p, last: made.away.players[0].last } : p)) }
    : made.away;
  const voice = (team: LiveTeam): VoicePlayer[] =>
    team.players.map((p: LivePlayer) => ({
      rosterId: p.id,
      jersey: p.jersey,
      first_name: p.first,
      last_name: p.last,
      spoken_forms: spokenForms(p.last),
      spot_mode: "normal" as VoicePlayer["spot_mode"],
    }));
  return { ...made, away, voice: { home: voice(made.home), away: voice(away), picks: [] } };
}

/** One of Deepgram's settled results: a word every 0.3 seconds. */
export function result(text: string, start: number): DeepgramResults {
  const words = text
    .split(/\s+/)
    .filter(Boolean)
    .map((word, i) => ({ word, start: start + i * 0.3, end: start + i * 0.3 + 0.25, confidence: 0.99 }));
  return {
    type: "Results",
    is_final: true,
    speech_final: true,
    start,
    duration: words.length * 0.3,
    channel: { alternatives: [{ transcript: text, confidence: 0.99, words }] },
  } as unknown as DeepgramResults;
}

/** What an item is called in the tables (types.ts). */
export function label(key: string, game: LiveGame): string {
  const [kind, who, ...rest] = key.split("|");
  if (kind === "story") return `story:${game.rail.find((s) => s.key === who)?.headline}`;
  if (kind === "fact")
    return `fact:${[...game.away.players, ...game.home.players].find((p) => p.id === who)?.facts.find((f) => f.toLowerCase().startsWith(rest[0]))}`;
  return key;
}

export function play(game: LiveGame, line: Line, extra: Item[] = []): string[] {
  const listening = buildListening(game, [...itemsOf(game), ...extra], game.rail, leaderKeys(game));
  const listener = createListener();
  let open: string[] = [];
  const board = (): Board => ({ open, picks: new Set() });
  let at = 0;
  const say = (text: string): string[] =>
    text.split("|").flatMap((final) => {
      const said = result(final.trim(), at);
      at = said.start + said.duration;
      // The matcher opens the names first, as on the live board.
      for (const word of said.channel.alternatives[0].words) {
        const heard = normalizeWord(word.word.replace(/'s$/, ""));
        const ids = [...game.away.players, ...game.home.players]
          .filter((p) => spokenForms(p.last).some((form) => form === heard || (p.last.includes(" ") && p.last.toLowerCase().split(" ").at(-1) === heard)))
          .map((p) => p.id);
        for (const id of ids) open = [id, ...open.filter((had) => had !== id)].slice(0, 3);
      }
      return listener.hear(listening, said, 1, board(), at * 1000);
    });
  if (line.before) {
    say(line.before);
    at += 2;
  }
  open = open.filter((id) => !line.shut?.includes(id));
  return say(line.said);
}
