import { describe, expect, it } from "vitest";
import { unnamed } from "@/components/myBoard/BoardWithNotes";
import { blankGame, blankNumbers } from "@/lib/practice/blankGame";
import data from "@/lib/practice/designTeams.json";
import { DESIGN_SPORTS } from "@/lib/practice/designTeams";
import { reading, whatsGiven } from "@/lib/waiting";
import { designFacts, PRESETS } from "@/lib/yourBoard/presets";
import { factCards } from "@/lib/yourBoard/info";
import { compare } from "@/lib/yourBoard/plan";
import { compose } from "@/lib/yourBoard/compose";
import { restStats } from "@/lib/yourBoard/stats";

// Custom boards are blank until teams are picked (Jed, Dec 29: "no placeholder
// teams for custom boards"), and each wait says what it's for.

describe("blankNumbers", () => {
  it("takes out the numbers and keeps the labels' own digits", () => {
    expect(blankNumbers("PTS 19.4, 3P% 39.2, 3PM 2")).toBe("PTS 00.0, 3P% 00.0, 3PM 0");
    expect(blankNumbers("Passing: C-A 168-251, YDS 2,214")).toBe("Passing: C-A 000-000, YDS 0,000");
    expect(blankNumbers("AVG .326, SB 27, 2B 14, +/- +12")).toBe("AVG .000, SB 00, 2B 00, +/- +00");
  });
});

describe("blankGame", () => {
  it.each(DESIGN_SPORTS)("%s: no made-up name, number or color is left", (sport) => {
    const game = blankGame(sport);
    const said = JSON.stringify(game);
    const names = [...data[sport].away, ...data[sport].home].map((row) => row.who.split("|")[2]);
    for (const name of [...names, "Harbor State", "Herons", "Ridgeline", "Bears", data[sport].coach.away.split(",")[0]]) {
      expect(said, name).not.toContain(name);
    }
    expect(game.away.players).toHaveLength(data[sport].away.length);
    expect(new Set(game.away.players.map((p) => p.id)).size).toBe(game.away.players.length);
    expect(game.away.color).toBe(game.home.color);
    // A Leaders box is still there to see and click.
    const [box] = factCards(game.away, "leaders", sport, null);
    expect(box.pairs[0][1]).toMatch(/^Last name [0.,]+$/);
    for (const player of game.away.players) {
      for (const { value } of restStats({ player, kind: null }, { stats: [] }, sport)) expect(value).not.toMatch(/[1-9]/);
    }
  });
});

describe("a note about a box", () => {
  it("says whose it is, never the team's name", () => {
    const game = blankGame("basketball");
    const own = { away: { ...game.away, school: "Lakeview", mascot: "Lakers" }, home: { ...game.home, school: "Mesa Grande", mascot: "" } };
    expect(unnamed("Team bar: Lakeview", own)).toBe("Team bar: the away team");
    expect(unnamed("Mesa Grande storylines", own)).toBe("the home team storylines");
    expect(unnamed("Heading: Starters", own)).toBe("Heading: Starters");
    // One name inside the other, and a mascot they share.
    const alike = { away: { ...game.away, school: "Central", mascot: "Tigers" }, home: { ...game.home, school: "Central Catholic", mascot: "Tigers" } };
    expect(unnamed("Central Catholic storylines", alike)).toBe("the home team storylines");
    expect(unnamed("Central Catholic Tigers in the field", alike)).toBe("the home team in the field");
    expect(unnamed("Central Tigers in the field", alike)).toBe("the away team in the field");
    expect(unnamed("Tigers", alike)).toBe("a team");
  });
});

describe("two teams' numbers side by side", () => {
  const who = { away: { team: blankGame("basketball").away }, home: { team: blankGame("basketball").home } };
  const part = (of: "away" | "home", pairs: [string, string][]) =>
    ({ of, infos: [{ key: of, kind: "results", title: "Results", lines: [], pairs, table: null }] }) as never;
  it("aren't matched up when an opponent was played twice, which would repeat the first score", () => {
    const once: [string, string][] = [
      ["Mesa", "W 60-50"],
      ["Salem", "L 40-50"],
    ];
    const twice: [string, string][] = [
      ["Mesa", "W 60-50"],
      ["Mesa", "L 40-50"],
    ];
    expect(compare([part("away", once), part("home", once)], who as never)).toHaveLength(2);
    expect(compare([part("away", twice), part("home", twice)], who as never)).toBeNull();
  });
});

describe("designFacts", () => {
  it("finds a design by its layout, whatever order its keys come back in", () => {
    const layout = compose(PRESETS.hockey?.[0]?.facts ?? PRESETS.basketball[0].facts)!;
    const shuffled = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(layout).reverse())));
    expect(compose(designFacts(shuffled)!)).toEqual(layout);
    expect(designFacts({ v: 1 })).toBeNull();
  });
});

describe("waits", () => {
  const file = (name: string, type = "") => ({ name, type });
  it("name what was given", () => {
    expect(whatsGiven([])).toBe("text");
    expect(whatsGiven([file("IMG_1.HEIC")])).toBe("photo");
    expect(whatsGiven([file("a.png"), file("b.jpg")])).toBe("photos");
    expect(whatsGiven([file("a.pdf"), file("b.jpg")])).toBe("files");
    expect(whatsGiven([file("roster", "application/pdf")])).toBe("pdf");
    expect(whatsGiven([file("stats.xlsx")])).toBe("sheet");
    expect(whatsGiven([file("stats.txt")])).toBe("file");
    expect(reading("photo").label).toBe("Reading your photo");
    expect(JSON.stringify(reading("text"))).not.toMatch(/file/i);
  });
});
