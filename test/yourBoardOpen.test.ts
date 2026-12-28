import { describe, expect, it } from "vitest";
import { designGame, type DesignSport } from "@/app/dev/styleguide/designTeams";
import { startingSections } from "@/lib/live/prep/sections";
import { chipStat } from "@/lib/yourBoard/plan";
import type { Face } from "@/lib/yourBoard/layout";
import { apart, openNumbers } from "@/lib/yourBoard/stats";

const opened = (sport: DesignSport, last: string, stats: string[]) => {
  const { away, home } = designGame(sport, null);
  const placed = [away, home].flatMap((t) => startingSections(t.players, sport).flatMap((s) => s.players)).find((p) => p.player.last === last)!;
  return openNumbers(placed, { stats }, sport);
};
const labels = (made: ReturnType<typeof openNumbers>) => made.more.map((s) => s.label);

describe("an open player's numbers under the table", () => {
  it("keeps volleyball's per-set numbers, in the table's Season row and not again under it", () => {
    const { tables, more } = opened("volleyball", "Trevino", ["K/S", "HIT%", "B/S", "D/S", "ACE"]);
    const season = tables[0].rows.find((row) => row.name === "Season")!;
    const said = Object.fromEntries(tables[0].cols.map((col, i) => [col.label, season.cells[i]]));
    expect(said).toMatchObject({ "K/S": "4.31", "B/S": "0.41", "D/S": "2.90", "HIT%": ".287" });
    expect(more).toEqual([]);
  });

  it("doesn't say an average again under another name", () => {
    expect(labels(opened("football", "Brandt", ["CAR", "YDS", "TD", "AVG"]))).toEqual([]);
  });

  it("doesn't join numbers the table already has apart", () => {
    expect(labels(opened("ice_hockey", "Novotny", ["G-A-PTS"]))).toEqual([]);
  });
});

describe("numbers where there's little room", () => {
  it("takes a joined line of goals, assists and points apart", () => {
    expect(apart([{ label: "G-A-PTS", value: "9-8-17" }])).toEqual([
      { label: "G", value: "9" },
      { label: "A", value: "8" },
      { label: "PTS", value: "17" },
    ]);
    expect(apart([{ label: "W-L-T", value: "10-2-1" }])).toHaveLength(1);
  });

  it("gives a backup's name a number that says something, not games played", () => {
    const { home } = designGame("basketball", null);
    const placed = startingSections(home.players, "basketball")
      .flatMap((s) => s.players)
      .find((p) => p.player.last === "Hollins")!;
    expect(chipStat(placed, { stats: ["GP/GS", "PTS"] } as unknown as Face, "basketball")).toBe("2.9 pts");
  });
});
