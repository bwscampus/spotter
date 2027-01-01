import { describe, expect, it } from "vitest";
import { itemsOf, leaderKeys } from "@/lib/live/said/items";
import { buildListening, createListener, type Listener } from "@/lib/live/said/listen";
import type { DeepgramResults } from "@/lib/deepgram/config";
import { heardGame, result } from "./said/harness";

// How the listener hears (Jed, Jan 1): sentences split across results, words Deepgram sends again or revises,
// and what was said before a click that brought something back. Made-up game: Marcus Bell is w-3, 16.9 a game.

const game = heardGame("basketball");
const listening = buildListening(game, itemsOf(game), game.rail, leaderKeys(game));
const PTS = "stat|w-3|season|pts|avg";
const NOW = 1_000_000;

/** Says things at a time in the call, in seconds; each arrives a moment after its last word, as Deepgram's do. */
function call(listener: Listener = createListener(), board = { open: ["w-3"], picks: new Set<string>() }) {
  const hear = (results: DeepgramResults, connection = 1, late = 0.4) =>
    listener.hear(listening, results, connection, board, NOW + (results.start + results.duration + late) * 1000);
  return { listener, hear, at: (seconds: number) => NOW + seconds * 1000 };
}

describe("hearing a sentence", () => {
  it("in two results, or three", () => {
    const { hear } = call();
    expect(hear(result("bell has", 0))).toEqual([]);
    expect(hear(result("17 points a", 0.6))).toEqual([]);
    expect(hear(result("game", 1.5))).toContain(PTS);
  });

  it("once, however many results come after it", () => {
    const { hear } = call();
    expect(hear(result("bell averaging 17 a game", 0))).toContain(PTS);
    expect(hear(result("brings it up the floor", 1.5))).toEqual([]);
    expect(hear(result("and a foul", 2.7))).toEqual([]);
  });

  it("sent again or revised: the new words take the old ones' place, and the same words don't gray twice", () => {
    const { hear } = call();
    expect(hear(result("bell averaging 17 a game", 0))).toContain(PTS);
    expect(hear(result("bell averaging 17 a game", 0))).toEqual([]);
    const second = call();
    expect(second.hear(result("bell averaging 70 a game", 0))).toEqual([]);
    expect(second.hear(result("bell averaging 17 a game", 0))).toContain(PTS);
  });

  it("not across a pause, or from the connection before", () => {
    const { hear } = call();
    hear(result("bell averaging", 0));
    expect(hear(result("17 to shoot", 4))).toEqual([]);
    expect(hear(result("17", 8))).toEqual([]);
    const second = call();
    second.hear(result("bell averaging", 0), 1);
    expect(second.hear(result("17", 0), 2)).toEqual([]);
  });

  it("'he' is the last player named, past the words still in memory, while the tile is open", () => {
    const named = call();
    named.hear(result("bell at the line", 0));
    named.hear(result("the crowd is up and the timeout is over now", 20));
    expect(named.hear(result("he's averaging 17 a game", 40))).toContain(PTS);
    const shut = call(createListener(), { open: [], picks: new Set() });
    shut.hear(result("bell at the line", 0));
    expect(shut.hear(result("he's averaging 17 a game", 3))).toEqual([]);
  });

  it("two players with the last name: neither, unless one of them is picked or is the only one open", () => {
    const twins = heardGame("basketball", true);
    const both = buildListening(twins, itemsOf(twins), twins.rail, leaderKeys(twins));
    const [first, second] = twins.away.players;
    const say = (open: string[], picks: string[]) =>
      createListener().hear(
        both,
        result(
          `${first.last.toLowerCase()} averaging ${Math.round(Number(itemsOf(twins).find((i) => i.key === `stat|${first.id}|season|pts|avg`)!.value))} a game`,
          0,
        ),
        1,
        { open, picks: new Set(picks) },
        NOW,
      );
    expect(say([first.id, second.id], [])).toEqual([]);
    expect(say([first.id, second.id], [first.id])).toContain(`stat|${first.id}|season|pts|avg`);
    expect(say([first.id], [])).toContain(`stat|${first.id}|season|pts|avg`);
  });
});

describe("brought back with a click", () => {
  it("the words already said never gray it again, even sent again or finished later; said again, they do", () => {
    const { listener, hear, at } = call();
    expect(hear(result("bell averaging 17 a game", 0))).toContain(PTS);
    listener.broughtBack(PTS, at(2.5));
    expect(hear(result("bell averaging 17 a game", 0), 1, 3)).toEqual([]);
    expect(hear(result("this season", 1.5), 1, 2)).toEqual([]);
    expect(hear(result("bell averaging 17 a game", 30))).toContain(PTS);
  });

  it("words spoken before the click that only arrive after it don't either", () => {
    const { listener, hear, at } = call();
    hear(result("here we go", 0));
    listener.broughtBack(PTS, at(12));
    expect(hear(result("bell averaging 17 a game", 10), 1, 3)).toEqual([]);
  });

  it("one item's click doesn't hold back another", () => {
    const { listener, hear, at } = call();
    hear(result("here we go", 0));
    listener.broughtBack("stat|w-3|season|reb|avg", at(12));
    expect(hear(result("bell averaging 17 a game", 10), 1, 3)).toContain(PTS);
  });
});

describe("what isn't listened for", () => {
  it("a storyline taken off the board", () => {
    const needs = game.rail.find((s) => s.headline.startsWith("Bell needs"))!;
    const key = `story|${needs.key}`;
    const words = needs.headline.toLowerCase().replace(/[.,]/g, "");
    const full = result(words, 0);
    expect(call().hear(full)).toContain(key);
    const without = buildListening(
      game,
      itemsOf(game),
      game.rail.filter((s) => s !== needs),
      leaderKeys(game),
    );
    expect(createListener().hear(without, full, 1, { open: ["w-3"], picks: new Set() }, NOW)).not.toContain(key);
  });
});
