import { describe, expect, it } from "vitest";
import { designGame, type DesignSport } from "@/lib/practice/designTeams";
import type { LivePlayer, LiveTeam } from "@/lib/live/board";
import { cleanFacts, compose, layoutSummary } from "@/lib/yourBoard/compose";
import { asks, fit } from "@/lib/yourBoard/fit";
import { blocksOf, cleanLayout, MAX_LAYOUT_BYTES, type BoardLayout } from "@/lib/yourBoard/layout";
import { cast, dress, groupsOf, guessTall, planBoard, type Teams } from "@/lib/yourBoard/plan";
import { ALL_PRESETS } from "@/lib/yourBoard/presets";

const SIZES: [number, number][] = [
  [1424, 780],
  [1264, 680],
];

function draw(layout: BoardLayout, teams: Teams, size = SIZES[0], open: string[] = []) {
  const who = cast(layout.sport, teams);
  const groups = { a: groupsOf(layout, "a", who.a.team, who.a.unit, null), b: groupsOf(layout, "b", who.b.team, who.b.unit, null) };
  const plan = planBoard(layout, teams, { groups, rail: game(layout.sport).rail, width: size[0] });
  const tall = guessTall(plan.items);
  const up = open.map((id) => ({ id, side: id.split(":")[0] }));
  const made = fit(plan.zone, { width: size[0], height: size[1], open: up, tall });
  return { plan, made, groups };
}
const game = (sport: string) => designGame(sport as DesignSport, null);
const teamsOf = (sport: string, change: (team: LiveTeam) => LiveTeam = (t) => t): Teams => {
  const { away, home } = game(sport);
  return { away: change(away), home: change(home), ball: "away" };
};
const layouts = ALL_PRESETS.map((preset) => ({ preset, layout: compose(preset.facts)! }));

/** Everyone in a team once: in a box, a strip or (football's other unit) out of sight. */
function everyone(teams: Teams, layout: BoardLayout, size = SIZES[0], open: string[] = []) {
  const { plan, made } = draw(layout, teams, size, open);
  const tiles = plan.items.filter((item) => item.is === "tile");
  const all = [teams.away, teams.home].flatMap((t) => t.players.map((p) => `${t.side}:${p.id}`)).sort();
  expect(tiles.map((t) => t.id).sort()).toEqual(all);
  const placed = tiles.filter((t) => made.boxes.has(t.id));
  for (const tile of tiles) if (tile.group) expect(made.boxes.has(tile.id), tile.id).toBe(true);
  // Inside the page, nothing on top of anything.
  const boxes = [...made.boxes].map(([id, b]) => ({ id, ...b }));
  for (const b of boxes) {
    expect(b.w > 0 && b.h > 0, `${b.id} ${JSON.stringify(b)}`).toBe(true);
    expect((b.x + b.w) * made.zoom, b.id).toBeLessThanOrEqual(size[0] + 1);
    expect((b.y + b.h) * made.zoom, b.id).toBeLessThanOrEqual(size[1] + 1);
  }
  // A spot's second string is written on its label.
  const written = (a: string, b: string) =>
    (a.startsWith("spot:") && made.modes.get(b) === "behind") || (b.startsWith("spot:") && made.modes.get(a) === "behind");
  boxes.forEach((a, i) => {
    for (const b of boxes.slice(i + 1)) {
      if (written(a.id, b.id)) continue;
      const apart = a.x + a.w <= b.x + 1.1 || b.x + b.w <= a.x + 1.1 || a.y + a.h <= b.y + 1.1 || b.y + b.h <= a.y + 1.1;
      if (!apart) throw new Error(`${a.id} over ${b.id}: ${JSON.stringify([a, b])}`);
    }
  });
  return { plan, made, placed };
}

describe("the approved layouts", () => {
  it.each(layouts)("$preset.id: a saved layout that reads back the same, under the column's limit", ({ preset, layout }) => {
    expect(layout).not.toBeNull();
    expect(cleanLayout(JSON.parse(JSON.stringify(layout)))).toEqual(layout);
    expect(JSON.stringify(layout).length).toBeLessThan(MAX_LAYOUT_BYTES / 2);
    expect(compose(cleanFacts(JSON.parse(JSON.stringify(preset.facts)))!)).toEqual(layout);
    expect(layoutSummary(layout).length).toBeGreaterThan(2);
  });

  it.each(layouts)("$preset.id: storylines, both bars and a place for everyone who's left", ({ layout }) => {
    const blocks = blocksOf(layout.page);
    expect(blocks.some((b) => b.is === "stories")).toBe(true);
    for (const of of ["a", "b"]) for (const is of ["team", "bench"]) expect(blocks.filter((b) => b.is === is && "of" in b && b.of === of)).toHaveLength(1);
    // A design that says exactly what's on it has no box for the rest.
    expect(blocks.some((b) => b.is === "facts" && b.shows.includes("rest"))).toBe(!layout.only);
  });

  it.each(layouts)("$preset.id: every player once, on the page, at both laptop sizes, with either offense up", ({ layout }) => {
    for (const size of SIZES) for (const ball of ["away", "home"] as const) everyone({ ...teamsOf(layout.sport), ball }, layout, size);
  });

  it.each(layouts)("$preset.id: each team's storylines are on a board of their own", ({ layout }) => {
    for (const size of SIZES) {
      const { plan, made } = draw(layout, teamsOf(layout.sport), size);
      const boards = plan.items.filter((item) => item.is === "stories");
      expect(boards.map((b) => b.team?.side).sort()).toEqual(["away", "home"]);
      for (const board of boards) {
        expect(made.boxes.has(board.id)).toBe(true);
        expect(board.stories.length).toBeGreaterThanOrEqual(10);
        expect(board.stories.every((story) => story.side === board.team?.side)).toBe(true);
      }
    }
  });

  it.each(layouts)("$preset.id: every pinned storyline is on the board", ({ layout }) => {
    const { plan } = draw(layout, teamsOf(layout.sport));
    const told = plan.items.flatMap((item) => (item.is === "stories" ? item.stories.map((s) => s.key) : []));
    expect(told.sort()).toEqual(
      game(layout.sport)
        .rail.map((s) => s.key)
        .sort(),
    );
  });

  it.each(layouts)("$preset.id: still whole with any player open, and with three", ({ layout }) => {
    const teams = teamsOf(layout.sport);
    const ids = [teams.away, teams.home].flatMap((t) => t.players.map((p) => `${t.side}:${p.id}`));
    for (const id of ids) {
      const { made } = everyone(teams, layout, SIZES[1], [id]);
      expect(made.modes.get(id)).toBe("open");
    }
    const three = [ids[0], ids[1], ids.at(-1)!];
    const { made } = everyone(teams, layout, SIZES[1], three);
    for (const id of three) expect(made.modes.get(id)).toBe("open");
  });
});

// -----------------------------------------------------------------------------
// Hard rosters
// -----------------------------------------------------------------------------

const grow = (team: LiveTeam, n: number): LiveTeam => ({
  ...team,
  players: Array.from({ length: n }, (_, i): LivePlayer => {
    const p = team.players[i % team.players.length];
    return i < team.players.length ? p : { ...p, id: `${p.id}-${i}`, who: `${p.last}|${i}`, last: `${p.last}${i}`, jersey: String(i % 99), starter: false };
  }),
});
const HARD: [string, (team: LiveTeam) => LiveTeam][] = [
  ["a full roster and more", (t) => grow(t, 45)],
  ["8 players", (t) => ({ ...t, players: t.players.slice(0, 8) })],
  ["no stats", (t) => ({ ...t, players: t.players.map((p) => ({ ...p, lead: [], more: [], season: [], career: [], games: [] })) })],
  ["no positions", (t) => ({ ...t, players: t.players.map((p) => ({ ...p, position: "" })) })],
  ["long names", (t) => ({ ...t, players: t.players.map((p) => ({ ...p, first: "Maximiliano-Alexander", last: "Featherstonehaugh-Villanueva" })) })],
  ["shared numbers", (t) => ({ ...t, players: t.players.map((p) => ({ ...p, jersey: "10" })) })],
  ["one player", (t) => ({ ...t, players: t.players.slice(0, 1) })],
  ["nobody marked a starter", (t) => ({ ...t, players: t.players.map((p) => ({ ...p, starter: false })) })],
];

describe("hard rosters on every layout", () => {
  for (const [name, change] of HARD)
    it.each(layouts)(`$preset.id: ${name}`, ({ layout }) => {
      const teams = teamsOf(layout.sport, change);
      everyone(teams, layout, SIZES[1]);
      const first = `home:${teams.home.players[0].id}`;
      everyone(teams, layout, SIZES[1], [first]);
    });

  it.each(layouts.filter((l) => l.layout.sport === "football"))("$preset.id: a 100-man football roster", ({ layout }) => {
    const teams = teamsOf("football", (t) => grow(t, 100));
    everyone(teams, layout, SIZES[1]);
  });
});

describe("what's measured", () => {
  // Drawn smaller, a page is wider: the board measures again then (components/live/yours/arrange.ts).
  it.each(layouts)("$preset.id: everything fit() needs was asked for first", ({ layout }) => {
    const teams = teamsOf(layout.sport);
    const { plan } = draw(layout, teams);
    const tall = guessTall(plan.items);
    for (const player of teams.away.players) {
      const open = [{ id: `away:${player.id}`, side: "away" }];
      const known = new Set(asks(plan.zone, { open }, 1264).map(([id, w]) => `${id}@${Math.round(w)}`));
      const missed = new Set<string>();
      const made = fit(plan.zone, {
        width: 1264,
        height: 680,
        open,
        tall: (id, w) => (known.has(`${id}@${Math.round(w)}`) || missed.add(`${id}@${Math.round(w)}`), tall(id, w)),
      });
      if (made.zoom === 1) expect([...missed]).toEqual([]);
    }
  });
});

describe("a long last name in a narrow box", () => {
  const longNamed = teamsOf("volleyball", (t) => ({ ...t, players: t.players.map((p) => ({ ...p, last: "Oyelaran-Whitcombe" })) }));
  const { layout } = layouts.find(({ preset }) => preset.id === "vb3")!;
  const tile = (teams: Teams) => {
    const { plan } = draw(layout, teams);
    const item = plan.items.find((i) => i.is === "tile" && i.group && i.size.top === null);
    if (item?.is !== "tile") throw new Error("no box");
    return item;
  };

  it("counts the lines it takes under the number, so there's a line of notes less", () => {
    const { size } = tile(longNamed);
    const height = size.least + size.extra + 60;
    expect(dress(size, height, 1, 200).lines - dress(size, height, 1, 108).lines).toBe(1);
  });

  it("changes nothing for a short one", () => {
    const { size } = tile(teamsOf("volleyball", (t) => ({ ...t, players: t.players.map((p) => ({ ...p, last: "Lang" })) })));
    expect(dress(size, size.least + 60, 1, 108)).toEqual(dress(size, size.least + 60, 1, 200));
  });
});
