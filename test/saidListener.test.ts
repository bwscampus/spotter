import { describe, expect, it } from "vitest";
import { factKey, itemsOf, leaderKeys } from "@/lib/live/said/items";
import { buildListening, createListener, type Listener } from "@/lib/live/said/listen";
import type { DeepgramResults } from "@/lib/deepgram/config";
import { heardGame, play, result } from "./said/harness";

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

  it("said again a moment later, it's said again: a partner may have clicked it back since", () => {
    const { hear } = call();
    const key = `story|${game.rail.find((s) => s.headline.startsWith("Westview has won 7"))!.key}`;
    expect(hear(result("the wolves have won 7 straight", 0))).toContain(key);
    expect(hear(result("bell is averaging 17 a game", 2.2))).toEqual([PTS]);
    expect(hear(result("like we said the wolves have won 7 straight", 4.4))).toContain(key);
    expect(hear(result("yes the wolves have won 7 straight", 7.2))).toContain(key);
    expect(hear(result("and the crowd loves it", 9.4))).toEqual([]);
  });

  it("a fact that counts double-doubles has something to listen for, and another count of them isn't it", () => {
    const more = heardGame("basketball");
    const player = more.home.players[0];
    player.facts = ["Three double-doubles in four games"];
    const on = (said: string) => play(more, { said, gray: [] });
    const fact = factKey(player.id, player.facts[0]);
    expect(on("price has 3 double doubles in 4 games")).toEqual([fact]);
    expect(on("price with a double double in 4 straight games")).toEqual([]);
    expect(on("price has 5 double doubles in 4 games")).toEqual([]);
    expect(on("price has a double double tonight")).toEqual([]);
  });

  it("this building is home only for the home team", () => {
    const hockey = heardGame("ice_hockey");
    const unbeaten = hockey.rail.find((story) => story.headline.startsWith("Iron Range is"))!;
    const say = (made: typeof hockey) => play(made, { said: "iron range has not lost in this building all year", gray: [] });
    expect(say(hockey)).toEqual([`story|${unbeaten.key}`]);
    expect(
      say({
        ...hockey,
        home: { ...hockey.away, side: "home" },
        away: { ...hockey.home, side: "away" },
        rail: hockey.rail.map((story) => (story === unbeaten ? { ...story, side: "away" } : story)),
      }),
    ).toEqual([]);
  });

  it("an ERA spelled out, consecutive ball games, and a run since a loss", () => {
    expect(play(heardGame("baseball"), { said: "castellanos his e r a is 0.70", gray: [] })).toEqual(["stat|m-18|season|pitch.era|rate"]);
    const double = game.rail.find((story) => story.headline.startsWith("Okafor has"))!;
    expect(play(game, { said: "okafor has a double double in 8 consecutive ball games", gray: [] })).toEqual([`story|${double.key}`]);
    expect(play(heardGame("football"), { said: "lincoln has reeled off 6 wins in a row since that loss", gray: [] })).toContain("team|away|streak");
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

describe("found in review, Jan 1", () => {
  it("a storyline can hold any word, even one JavaScript has a meaning for", () => {
    const game = heardGame("basketball");
    const [story] = game.rail;
    const rail = [{ ...story, headline: "Her father is a constructor, and she has 3 brothers" }];
    const items = [{ key: `fact|${game.home.players[0].id}|x`, value: "Constructor of the year, 12 points a game" }];
    expect(() => buildListening(game, [...itemsOf(game), ...items], rail)).not.toThrow();
    const listening = buildListening(game, itemsOf(game), game.rail);
    expect(createListener().hear(listening, result("the constructor of this building", 0), 1, { open: [], picks: new Set() }, NOW)).toEqual([]);
  });

  it("after a reconnect, he is still the last player named", () => {
    const game = heardGame("basketball");
    const listening = buildListening(game, itemsOf(game), game.rail);
    const points = (id: string) => listening.stats.get(id)?.find((stat) => stat.key.endsWith("|season|pts|avg"));
    const [one, two] = game.home.players.filter((p) => points(p.id));
    const board = { open: [one.id, two.id], picks: new Set<string>() };
    const listener = createListener();
    listener.hear(listening, result(`${one.last} brings it up`, 0), 1, board, NOW);
    listener.hear(listening, result("and the crowd is loud", 20), 1, board, NOW + 20_000);
    listener.hear(listening, result(`${two.last} with the ball`, 24), 1, board, NOW + 24_000);
    const said = result(`he is averaging ${points(one.id)!.value} a game`, 0);
    expect(listener.hear(listening, said, 2, board, NOW + 30_000)).not.toContain(points(one.id)!.key);
    const his = result(`he is averaging ${points(two.id)!.value} a game`, 5);
    expect(listener.hear(listening, his, 2, board, NOW + 35_000)).toContain(points(two.id)!.key);
  });

  it("plus and minus are part of the number", () => {
    const game = heardGame("ice_hockey");
    const player = game.home.players[0];
    const key = `stat|${player.id}|season|pm|total`;
    const hears = (value: string, words: string) =>
      createListener().hear(
        buildListening(game, [{ key, value }], []),
        result(`${player.last} is a ${words} on the season`, 0),
        1,
        { open: [player.id], picks: new Set() },
        NOW,
      );
    expect(hears("+19", "plus 19")).toEqual([key]);
    expect(hears("+19", "minus 19")).toEqual([]);
    expect(hears("-5", "minus 5")).toEqual([key]);
    expect(hears("-5", "plus 5")).toEqual([]);
  });
});
