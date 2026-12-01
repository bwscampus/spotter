import { describe, expect, it } from "vitest";
import { ALERT_ORDER, ALERTS, pickAlert } from "@/lib/board/alerts";
import { boardPlayersOf, linkPlayers } from "@/lib/board/boardGame";
import { boardKey, byNumber, isBoardPlayer, toBoardPlayer } from "@/lib/board/boardPlayer";
import { countNamed, FLIP_AFTER } from "@/lib/board/flip";
import { buildLayout, defaultTemplate, keysShowing, MIN_POSITIONED, templateFor } from "@/lib/board/layout";
import { isSpecialist, playsDefense, playsOffense, rolesOf } from "@/lib/board/positions";
import { seatFor } from "@/lib/board/seat";
import type { BoardPlayer, Side } from "@/lib/board/types";
import { BoothScreen } from "@/lib/game/boothScreen";
import { browserFamily, runsLiveBoard } from "@/lib/game/liveBrowser";
import { buildPracticeGame, PRACTICE_NAMES } from "@/lib/practice/practiceGame";
import type { WatchlistPlayer } from "@/lib/watchlist";

// =============================================================================
// The board's pure logic (build phase 2): what a box says, where every box
// goes for each template, when football flips, and which alert shows.
// Every player and school here is made up.
// =============================================================================

let made = 0;
function player(side: Side, no: string, last: string, pos = "", extra: Partial<BoardPlayer> = {}): BoardPlayer {
  made += 1;
  return { key: `${side}${no}-${last}-${made}`, side, no, first: "Sam", last, pron: null, pos, meta: pos, lines: [], scoring: "", facts: [], priority: 0, starter: false, spotted: true, ...extra };
}

/** A full football team: 11 on offense, 11 on defense, a kicker, and two backups. */
function footballTeam(side: Side): BoardPlayer[] {
  const offense = ["LT", "LG", "C", "RG", "RT", "TE", "TE", "RB", "QB", "WR", "WR", "WR"];
  const defense = ["DE", "DT", "DT", "DE", "OLB", "MLB", "OLB", "CB", "CB", "FS", "SS", "NB"];
  return [
    ...offense.map((pos, index) => player(side, String(50 + index), `Off${index}`, pos, { priority: 5 })),
    ...defense.map((pos, index) => player(side, String(20 + index), `Def${index}`, pos, { priority: 5 })),
    player(side, "40", "Kicker", "K/P"),
    player(side, "12", "Backup", "QB"),
    player(side, "99", "Mystery", ""),
  ];
}

describe("a board player", () => {
  const card: WatchlistPlayer = {
    jersey: "00",
    first_name: "MARCO",
    last_name: "CASTELLANO",
    position: "RB",
    grade: "Sr",
    height: "5-10",
    weight: null,
    side: "A",
    stat_lines: ["146 car · 943 yds"],
    rosterId: "row-1",
    face: {
      jersey: "00", longJersey: false, position: "RB", plain: "", before: "kass-teh-", stressed: "YAH", after: "-no", smallFirst: "Marco ", smallLast: "Castellano",
      season: [
        { value: "146", label: "car", estimated: false, group: 0 },
        { value: "943", label: "yds", estimated: false, group: 0 },
        { value: "12", label: "rec", estimated: false, group: 1 },
      ],
      seasonText: "", facts: ["57 yds from 1,000"], scoring: [{ value: "11", label: "TD", estimated: false }],
    },
  };

  it("keeps the jersey as printed, so 0 and 00 stay different", () => {
    expect(toBoardPlayer(card, true).no).toBe("00");
    expect(toBoardPlayer({ ...card, jersey: "0" }, true).no).toBe("0");
    expect(toBoardPlayer({ ...card, jersey: null }, true).no).toBe("–");
  });

  it("takes its key from the saved row, so the board, the engine and a partner's laptop agree", () => {
    expect(boardKey(card)).toBe("row-1");
    expect(boardKey({ ...card, rosterId: undefined })).toBe("A|00|CASTELLANO");
  });

  it("shows a pronunciation only when one was given, split at its stressed syllable", () => {
    expect(toBoardPlayer(card, true).pron).toEqual({ before: "kass-teh-", stressed: "YAH", after: "-no" });
    const plain = { ...card, face: { ...card.face!, before: "", stressed: "", after: "" } };
    expect(toBoardPlayer(plain, true).pron).toBeNull();
  });

  it("writes one stat line per group, title-cases the name and leaves a missing part out of the meta line", () => {
    const built = toBoardPlayer(card, true);
    expect(built.lines).toEqual(["146 car · 943 yds", "12 rec"]);
    expect(built.scoring).toBe("11 TD");
    expect(built.first).toBe("Marco");
    expect(built.last).toBe("Castellano");
    expect(built.meta).toBe("RB · Sr · 5-10");
    expect(built.facts).toEqual(["57 yds from 1,000"]);
  });

  it("never invents a stat line", () => {
    const bare = { ...card, stat_lines: [], face: { ...card.face!, season: [], scoring: [] } };
    expect(toBoardPlayer(bare, true).lines).toEqual([]);
    expect(toBoardPlayer(bare, true).scoring).toBe("");
  });

  it("reads back out of storage only when it is whole", () => {
    expect(isBoardPlayer(toBoardPlayer(card, false))).toBe(true);
    expect(isBoardPlayer({ ...toBoardPlayer(card, false), lines: "146 car" })).toBe(false);
    expect(isBoardPlayer(null)).toBe(false);
  });

  it("sorts by jersey with 00 before 0, and no number last", () => {
    const sorted = [player("H", "12", "C"), player("H", "0", "B"), player("H", "–", "Z"), player("H", "00", "A"), player("H", "5", "D")].sort(byNumber);
    expect(sorted.map((each) => each.no)).toEqual(["00", "0", "5", "12", "–"]);
  });
});

describe("football positions", () => {
  it("reads what rosters print", () => {
    expect(rolesOf("QB")).toEqual([{ group: "QB" }]);
    expect(rolesOf("WR/DB").map((role) => role.group)).toEqual(["WR", "DB"]);
    expect(rolesOf("OT")).toEqual([{ group: "OL", slot: "T" }]);
    expect(rolesOf("ilb")).toEqual([{ group: "LB", slot: "MLB" }]);
    expect(rolesOf("ATH")).toEqual([]);
    expect(rolesOf("")).toEqual([]);
  });

  it("knows which unit a player is on", () => {
    expect(playsOffense(rolesOf("WR/DB")) && playsDefense(rolesOf("WR/DB"))).toBe(true);
    expect(playsDefense(rolesOf("QB"))).toBe(false);
    expect(isSpecialist(rolesOf("K/P"))).toBe(true);
    expect(isSpecialist(rolesOf("K/WR"))).toBe(false);
  });
});

describe("the football board", () => {
  const players = [...footballTeam("A"), ...footballTeam("H")];

  it("draws both layers before the game: each team with the ball", () => {
    const layout = buildLayout("football", "F1", players);
    expect(layout.canFlip).toBe(true);
    expect(layout.direction).toBe("column");
    expect(layout.layers.map((layer) => layer.poss)).toEqual(["A", "H"]);
    const [awayBall] = layout.layers;
    expect(awayBall.halves.map((half) => `${half.side} ${half.label} ${half.ball}`)).toEqual(["A OFFENSE true", "H DEFENSE false"]);
  });

  it("F1 gives each starting spot a box, linemen first, and makes backups and specialists chips", () => {
    const offense = buildLayout("football", "F1", players).layers[0].halves[0];
    expect(offense.grids.map((grid) => grid.cols)).toEqual([7, 5]);
    const named = (key: string) => players.find((each) => each.key === key)!;
    expect(offense.grids[0].cells.map((cell) => named(cell.key).pos)).toEqual(["LT", "LG", "C", "RG", "RT", "TE", "TE"]);
    expect(offense.grids[1].cells.map((cell) => named(cell.key).pos)).toEqual(["RB", "QB", "WR", "WR", "WR"]);
    // The backup quarterback, the kicker and the player with no position.
    expect(offense.bench.map((chip) => named(chip.key).last).sort()).toEqual(["Backup", "Kicker", "Mystery"]);
    expect(offense.bench.find((chip) => named(chip.key).last === "Kicker")!.role).toBe("K/P");
  });

  it("the stat leader starts when nobody is marked, and a marked starter beats him", () => {
    const quarterbacks = (starterMarked: boolean) => {
      const team = footballTeam("A").map((each) => (each.last === "Backup" ? { ...each, priority: 9, starter: false } : each.pos === "QB" ? { ...each, starter: starterMarked } : each));
      const layout = buildLayout("football", "F1", [...team, ...footballTeam("H")]);
      const key = layout.layers[0].halves[0].grids[1].cells[1].key;
      return team.find((each) => each.key === key)!.last;
    };
    expect(quarterbacks(false)).toBe("Backup");
    expect(quarterbacks(true)).toBe("Off8");
  });

  it("puts a two-way player on both of his team's units", () => {
    const twoWay = player("A", "3", "Both", "WR/DB", { priority: 99 });
    const layout = buildLayout("football", "F1", [...players, twoWay]);
    const awayOffense = keysShowing({ poss: "A", halves: [layout.layers[0].halves[0]] });
    const awayDefense = keysShowing({ poss: "H", halves: [layout.layers[1].halves[1]] });
    expect(awayOffense.has(twoWay.key)).toBe(true);
    expect(awayDefense.has(twoWay.key)).toBe(true);
  });

  it("opens overlays toward the middle: down from the top half, up from the bottom", () => {
    const [top, bottom] = buildLayout("football", "F1", players).layers[0].halves;
    expect(top.grids[0].cells[0].dir).toBe("dr");
    expect(top.grids[0].cells[6].dir).toBe("dl");
    expect(bottom.grids[0].cells[0].dir).toBe("ur");
  });

  it("F2 places the same starters where they line up", () => {
    const offense = buildLayout("football", "F2", players).layers[0].halves[0];
    expect(offense.grids).toHaveLength(1);
    expect(offense.grids[0].cols).toBe(8);
    const quarterback = offense.grids[0].cells.find((cell) => players.find((each) => each.key === cell.key)!.pos === "QB")!;
    expect([quarterback.row, quarterback.col]).toEqual([1, 4]);
  });

  it("F3 lists the whole unit by number with the position on the box, and no chips", () => {
    const offense = buildLayout("football", "F3", players).layers[0].halves[0];
    expect(offense.grids[0].showPos).toBe(true);
    expect(offense.bench).toEqual([]);
    const numbers = offense.grids[0].cells.map((cell) => Number(players.find((each) => each.key === cell.key)!.no));
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
  });

  it("falls back to number order for a team with no positions to draw from", () => {
    const bare = Array.from({ length: MIN_POSITIONED + 4 }, (_, index) => player("A", String(index + 1), `P${index}`));
    const layout = buildLayout("football", "F1", [...bare, ...footballTeam("H")]);
    const awayOffense = layout.layers[0].halves[0];
    expect(awayOffense.grids).toHaveLength(1);
    expect(awayOffense.grids[0].cells).toHaveLength(bare.length);
    // Everyone is on both of that team's units, so naming him never looks like a change of possession.
    expect(layout.layers[1].halves[1].grids[0].cells).toHaveLength(bare.length);
  });
});

describe("the court board", () => {
  const team = (side: Side, count = 12) => Array.from({ length: count }, (_, index) => player(side, String(index), `P${index}`, "G", { priority: index < 5 ? 10 - index : 0 }));
  const players = [...team("H"), ...team("A")];

  it("is the default for every sport but football", () => {
    expect(defaultTemplate("football")).toBe("F1");
    for (const sport of ["basketball", "ice_hockey", "volleyball", "baseball"]) expect(defaultTemplate(sport)).toBe("B1");
    // A football template means nothing on a court, and the other way round.
    expect(templateFor("basketball", "F2")).toBe("B1");
    expect(templateFor("football", "B3")).toBe("F1");
  });

  it("puts home on the right unless told otherwise (Jed, Nov 30), and never flips", () => {
    const layout = buildLayout("basketball", "B1", players);
    expect(layout.canFlip).toBe(false);
    expect(layout.direction).toBe("row");
    expect(layout.layers).toHaveLength(1);
    expect(layout.layers[0].halves.map((half) => half.side)).toEqual(["A", "H"]);
    expect(buildLayout("basketball", "B1", players, { homeSide: "left" }).layers[0].halves.map((half) => half.side)).toEqual(["H", "A"]);
  });

  it("B1 is every player by number, three to a row; B3 is four", () => {
    expect(buildLayout("basketball", "B1", players).layers[0].halves[0].grids[0].cols).toBe(3);
    expect(buildLayout("basketball", "B3", players).layers[0].halves[0].grids[0].cols).toBe(4);
    expect(buildLayout("ice_hockey", "B1", [...team("H", 22), ...team("A", 22)]).layers[0].halves[0].grids[0].cols).toBe(4);
  });

  it("B2 boxes the starters and chips the bench", () => {
    const half = buildLayout("basketball", "B2", players).layers[0].halves[0];
    expect(half.grids[0].cells).toHaveLength(5);
    expect(half.bench).toHaveLength(7);
    expect(half.benchLabel).toBe("BENCH");
  });

  it("marks nobody a starter when the roster says nothing and there are no stats", () => {
    const unknown = [...team("H"), ...team("A")].map((each) => ({ ...each, priority: 0 }));
    expect(buildLayout("basketball", "B1", unknown).starters.size).toBe(0);
  });
});

describe("football's possession flip", () => {
  it(`takes ${FLIP_AFTER} names in a row that aren't on the units showing`, () => {
    let streak = 0;
    const steps = [false, false, false].map((showing) => {
      const counted = countNamed(streak, showing);
      streak = counted.streak;
      return counted.flip;
    });
    expect(steps).toEqual([false, false, true]);
    expect(streak).toBe(0);
  });

  it("one name that is on the board starts the count again", () => {
    const first = countNamed(0, false);
    const second = countNamed(first.streak, false);
    const third = countNamed(second.streak, true);
    expect(third).toEqual({ streak: 0, flip: false });
    expect(countNamed(third.streak, false)).toEqual({ streak: 1, flip: false });
  });
});

describe("the alert strip", () => {
  it("shows one alert: the most important that is active", () => {
    const active = [ALERTS.sleep(), ALERTS.notListening(), ALERTS.quiet(), ALERTS.micError()];
    expect(pickAlert(active, new Set())?.kind).toBe("mic_error");
    expect(pickAlert([ALERTS.sleep(), ALERTS.partnerIn("A booth partner")], new Set())?.kind).toBe("partner_in");
    expect(pickAlert([], new Set())).toBeNull();
  });

  it("keeps the handoff's order: disconnected, reconnecting, quiet, not listening, full screen, partner and roster, sleep", () => {
    const at = (kind: (typeof ALERT_ORDER)[number]) => ALERT_ORDER.indexOf(kind);
    const order = [at("mic_error"), at("reconnecting"), at("quiet"), at("not_listening"), at("full_screen"), at("partner_in"), at("roster"), at("sleep")];
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it("a closed alert stays closed and the next one shows; a problem can't be closed", () => {
    const active = [ALERTS.fullScreen(), ALERTS.sleep()];
    expect(pickAlert(active, new Set(["full_screen"]))?.kind).toBe("sleep");
    expect(pickAlert([ALERTS.micError()], new Set(["mic_error"]))?.kind).toBe("mic_error");
  });

  it("uses the handoff's words", () => {
    expect(ALERTS.quiet().head).toBe("Too quiet to hear names.");
    expect(ALERTS.micError().action?.label).toBe("Choose mic");
    expect(ALERTS.notListening().body).toBe("Press Start listening so names open boxes. Tapping still works.");
    expect(ALERTS.fullScreen().action?.label).toBe("Go full screen");
    expect(ALERTS.sleep().body).toBe("Set this computer to never sleep while you call.");
  });
});

describe("the seat", () => {
  it("is PA only for someone who only does public address", () => {
    expect(seatFor(["public_address"])).toBe("pa");
    expect(seatFor(["public_address", "radio_pbp"])).toBe("pbp");
    expect(seatFor(["tv_color"])).toBe("color");
    expect(seatFor(["tv_color", "tv_pbp"])).toBe("pbp");
    expect(seatFor([])).toBe("pbp");
  });
});

describe("which browsers run the live board", () => {
  const UA = {
    chrome: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
    safari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
    firefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0",
  };

  it("tells them apart, though Edge and Chrome both say Chrome and Safari", () => {
    expect(browserFamily(UA.chrome)).toBe("chrome");
    expect(browserFamily(UA.edge)).toBe("edge");
    expect(browserFamily(UA.safari)).toBe("safari");
    expect(browserFamily(UA.firefox)).toBe("firefox");
    expect(browserFamily("")).toBe("other");
  });

  it("lets Chrome and Edge in, and keeps Safari and Firefox out until Safari is tested", () => {
    expect(runsLiveBoard("chrome") && runsLiveBoard("edge")).toBe(true);
    expect(runsLiveBoard("safari") || runsLiveBoard("firefox") || runsLiveBoard("other")).toBe(false);
  });
});

describe("the practice game", () => {
  const game = buildPracticeGame();
  const board = boardPlayersOf(game);

  it("is Valley Ridge at Harbor Prep, football, and is never recorded", () => {
    expect(game.away.name).toBe("Valley Ridge");
    expect(game.home.name).toBe("Harbor Prep");
    expect(game.sport).toBe("football");
    expect(game.recorded).toBe(false);
  });

  it("has a box for every sample player, with the stat lines as written", () => {
    expect(board.length).toBeGreaterThan(70);
    const castellano = board.find((each) => each.key === "practice-vr22")!;
    expect(castellano.last).toBe("Castellano");
    expect(castellano.pron).toEqual({ before: "kass-teh-", stressed: "YAH", after: "-no" });
    expect(castellano.lines[0]).toBe("146 car, 943 yds, 11 TD");
    expect(castellano.facts).toEqual(["57 yds from 1,000"]);
    expect(castellano.starter).toBe(true);
  });

  it("every practice name opens a box the engine can also open by voice", () => {
    const links = linkPlayers(game, board);
    for (const name of PRACTICE_NAMES) {
      const engineKeys = new Set(links.keyOf.values());
      expect(engineKeys.has(name.key), name.name).toBe(true);
      expect(links.playerOf.get(name.key)?.last_name, name.name).toBe(name.name);
    }
  });

  it("draws full units from the sample rosters", () => {
    const layout = buildLayout("football", "F1", board);
    const offense = layout.layers[0].halves[0];
    expect(offense.grids.map((grid) => grid.cols)).toEqual([7, 5]);
  });
});

describe("a tap on the board", () => {
  const entries = buildPracticeGame().watchlist;
  const players = entries.flatMap((entry) => entry.players ?? []);
  const [a, b, c, d] = players;

  it("opens the box as the newest, and a fourth pushes the oldest off", () => {
    const screen = new BoothScreen(entries);
    screen.fromTap(a, 1000);
    screen.fromTap(b, 2000);
    screen.fromTap(c, 3000);
    expect(screen.players()).toEqual([c, b, a]);
    screen.fromTap(d, 4000);
    expect(screen.players()).toEqual([d, c, b]);
  });

  it("tapping an open box moves it to newest", () => {
    const screen = new BoothScreen(entries);
    screen.fromTap(a, 1000);
    screen.fromTap(b, 2000);
    screen.fromTap(a, 3000);
    expect(screen.players()).toEqual([a, b]);
  });

  it("X on a tapped box just closes it: nothing was matched, so nothing was wrong", () => {
    const screen = new BoothScreen(entries);
    screen.fromTap(a, 1000);
    screen.fromTap(b, 2000);
    expect(screen.takeDown(0, 2500)).toEqual({ tap: b });
    expect(screen.players()).toEqual([a]);
    expect(screen.sourceOf(a)).toBe("tap");
  });
});
