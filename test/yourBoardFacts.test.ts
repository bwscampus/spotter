import { describe, expect, it } from "vitest";
import type { LiveTeam } from "@/lib/live/board";
import type { TeamCard } from "@/lib/yourBoard/contents";
import { designGame, type DesignSport } from "@/lib/practice/designTeams";
import { compose } from "@/lib/yourBoard/compose";
import { fit } from "@/lib/yourBoard/fit";
import { infoFor } from "@/lib/yourBoard/info";
import { cast, groupsOf, guessTall, planBoard, type Plan, type Teams } from "@/lib/yourBoard/plan";
import { ALL_PRESETS } from "@/lib/yourBoard/presets";
import { restStats } from "@/lib/yourBoard/stats";

// Jed, Dec 29: "it also duplicated things randomly. EVERYTHING NEEDS TO BE
// ACCURATE." Made-up teams with what a college site's files leave behind: a
// staff table filed as something else, the coach in it and in the bar.

const COACH = "Marla Quillfeather";
const staff: TeamCard = {
  side: null,
  kind: "other",
  title: "Coaching staff",
  lines: [],

  table: {
    cols: [],
    rows: [
      ["Head Coach", COACH],
      ["Assistant Coach", "Devin Astley"],
      ["Athletic Trainer", "Rowan Pike"],
    ],
  },
};
const game = (sport: string) => designGame(sport as DesignSport, null);
const college = (team: LiveTeam): LiveTeam => ({
  ...team,
  coach: COACH,
  cards: [...(team.cards ?? []).filter((c) => c.kind !== "coach" && c.kind !== "staff"), staff],
});
const teamsOf = (sport: string): Teams => ({ away: college(game(sport).away), home: college(game(sport).home), ball: "away" });

function draw(id: string, size: [number, number] = [1424, 780]) {
  const preset = ALL_PRESETS.find((p) => p.id === id)!;
  const layout = compose(preset.facts)!;
  const teams = teamsOf(layout.sport);
  const who = cast(layout.sport, teams);
  const groups = { a: groupsOf(layout, "a", who.a.team, who.a.unit, null), b: groupsOf(layout, "b", who.b.team, who.b.unit, null) };
  const plan = planBoard(layout, teams, { groups, rail: game(layout.sport).rail, width: size[0] });
  return { layout, teams, plan, made: fit(plan.zone, { width: size[0], height: size[1], open: [], tall: guessTall(plan.items) }) };
}

/** Every box of team information a board has, with whose it is. */
const boxes = (plan: Plan) =>
  plan.items.flatMap((item) =>
    item.is === "info"
      ? item.parts.flatMap((p) => p.infos.map((info) => ({ side: p.team.side, info })))
      : item.is === "line"
        ? item.infos.map((info) => ({ side: item.side, info }))
        : [],
  );

describe("no fact twice on a board", () => {
  it.each(ALL_PRESETS.map((p) => p.id))("%s", (id) => {
    const { plan } = draw(id);
    for (const side of ["away", "home"]) {
      const mine = boxes(plan).filter((b) => b.side === side);
      const inBar = plan.items.some((item) => item.is === "team" && item.team.side === side && item.shows.includes("coach"));
      const said = mine.flatMap(({ info }) => [
        ...info.lines,
        ...info.pairs.map((p) => p.join(" ")),
        ...(info.table?.rows.map((r) => `${info.title} ${r.join(" ")}`) ?? []),
      ]);
      expect(new Set(said).size, said.join("\n")).toBe(said.length);
      if (inBar) expect(JSON.stringify(mine)).not.toContain(COACH);
    }
  });
});

describe("what's left over", () => {
  const team = teamsOf("basketball").home;

  it("has no coach or staff list when the team's bar says the coach", () => {
    const rest = infoFor(team, ["rest"], "basketball", null, new Set(["coach"]));
    expect(rest.length).toBeGreaterThan(0);
    expect(rest.some((info) => /coach|staff/i.test(info.title) || info.kind === "coach" || info.kind === "staff")).toBe(false);
    expect(JSON.stringify(rest)).not.toContain(COACH);
  });

  it("still has a staff box a board asks for by name", () => {
    expect(JSON.stringify(infoFor({ ...team, cards: [{ ...staff, kind: "staff" }] }, ["staff"], "basketball", null, new Set()))).toContain("Devin Astley");
  });
});

describe("the next two games", () => {
  const at = (date: string, opponent: string, result: string | null, today = false) =>
    ({ date, opponent, result, today, site: "H" }) as unknown as LiveTeam["results"][number];
  const team: LiveTeam = {
    ...teamsOf("basketball").home,
    results: [
      at("2026-12-19", "Larkmoor", "W 70-61"),
      at("2026-12-29", "Fenwick Vale", null, true),
      at("2026-12-30", "Osprey Bay", null),
      at("2027-01-02", "Tarn Hollow", null),
      at("2027-01-06", "Brindle", null),
    ],
  };

  it("are the two after today's, and today's isn't one", () => {
    const [card] = infoFor(team, ["upcoming"], "basketball", null, new Set());
    expect(card.lines).toHaveLength(2);
    expect(card.lines.join()).toMatch(/Osprey Bay.*Tarn Hollow/);
    expect(card.lines.join()).not.toMatch(/Fenwick Vale|Brindle/);
  });

  it("don't say the next one again beside a box that has it", () => {
    const used = new Set<string>();
    expect(infoFor({ ...team, cards: [] }, ["next"], "basketball", null, used)).toHaveLength(1);
    const [card] = infoFor({ ...team, cards: [] }, ["upcoming"], "basketball", null, used);
    expect(card.lines.join()).not.toContain("Osprey Bay");
    expect(card.lines.join()).toContain("Tarn Hollow");
  });
});

describe("home over away, matchup bottom right", () => {
  it.each([[[1424, 780]], [[1264, 680]]] as [[number, number]][])("puts everything where it says at %j", (size) => {
    const { plan, made, teams } = draw("bb0", size);
    const at = (test: (item: Plan["items"][number]) => boolean) => made.boxes.get(plan.items.find(test)!.id)!;
    const bar = (side: string) => at((i) => i.is === "team" && i.team.side === side);
    const stories = (side: string) => at((i) => i.is === "stories" && i.team?.side === side);
    const matchup = at((i) => i.is === "matchup");
    expect(bar("home").y).toBeLessThan(bar("away").y);
    expect(stories("home").x).toBeLessThan(bar("home").x);
    expect(stories("away").x).toBeGreaterThan(bar("home").x);
    expect(matchup.x).toBe(stories("away").x);
    expect(matchup.y).toBeGreaterThan(stories("away").y);
    expect([...new Set(boxes(plan).map((b) => b.info.kind))]).toEqual(["upcoming"]);
    expect(plan.items.filter((i) => i.is === "tile")).toHaveLength(teams.home.players.length + teams.away.players.length);
  });

  it("leaves a bench line room for both of its numbers, whole", () => {
    for (const size of [
      [1424, 780],
      [1264, 680],
    ] as [number, number][]) {
      const { plan, made } = draw("bb0", size);
      const lines = plan.items.filter((i) => i.is === "tile" && i.face.form === "line" && made.modes.get(i.id) === "rest");
      expect(lines.length).toBeGreaterThan(3);
      for (const item of lines) {
        if (item.is !== "tile") continue;
        const stats = restStats(item.placed, item.face, "basketball");
        expect(stats.map((s) => s.label)).toEqual(["PPG", "RPG"]);
        const { w } = made.boxes.get(item.id)!;
        // The number, the gaps and the edge, then the name's share: the rest holds the stats' own width.
        expect(w - 34 - 12 - 8 - (w * item.dress.who) / 100, `${item.id} ${w}`).toBeGreaterThanOrEqual(110);
      }
    }
  });
});

it("a coaches' poll and a coach's notes are about the team, so they stay", () => {
  const team = college(game("basketball").home);
  const notes = ["Coaches' poll", "Coach's notes"].map((title): TeamCard => ({
    side: null,
    kind: "other",
    title,
    lines: ["Receiving votes"],

    table: null,
  }));
  const titles = infoFor({ ...team, cards: [staff, ...notes] }, ["rest"], "basketball", null, new Set(["coach"])).map((info) => info.title);
  expect(titles).toEqual(expect.arrayContaining(["Coaches' poll", "Coach's notes"]));
  expect(titles).not.toContain("Coaching staff");
});

it("both score by quarter boxes stay; only a repeat for conference games goes", () => {
  const { home } = game("basketball");
  const quarters = ["Points by quarter", "Opponent points by quarter", "Points by quarter, conference games"].map((title, i): TeamCard => ({
    side: null,
    kind: "quarters",
    title,
    lines: [],
    table: { cols: ["1", "2"], rows: [["Us", String(i), "9"]] },
  }));
  const titles = infoFor({ ...home, cards: quarters }, ["quarters"], "basketball", null, new Set()).map((info) => info.title);
  expect(titles).toEqual(["Points by quarter", "Opponent points by quarter"]);
});
