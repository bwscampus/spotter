import { describe, expect, it } from "vitest";
import { asks, fit, spread, type Fit, type PlayersZone, type Room, type Zone } from "@/lib/yourBoard/fit";

const players = (id: string, n: number, more: Partial<PlayersZone> = {}): PlayersZone => {
  const tiles = Array.from({ length: n }, (_, i) => `${id}${i}`);
  return {
    z: "players",
    id,
    size: 1,
    band: `${id}-band`,
    tag: null,
    most: n,
    tiles,
    lead: new Set(),
    first: null,
    top: n,
    across: 2,
    down: false,
    least: 40,
    want: 80,
    noted: 40,
    wide: 90,
    gap: 4,
    spots: null,
    chips: Object.fromEntries(tiles.map((t) => [t, 100])),
    filler: [],
    ...more,
  };
};
const page = (...of: Zone[]): Zone => ({ z: "cols", of, size: 1, gap: 8 });
const stack = (...of: Zone[]): Zone => ({ z: "rows", of, size: 1, gap: 4 });
const room = (width: number, height: number, open: Room["open"] = [], tall = 220): Room => ({
  width,
  height,
  open,
  tall: (id) => (id.startsWith("block") ? { full: 160, least: 50 } : { full: tall, least: tall }),
});

/** Everything's inside the page, and no two things share a spot. */
function sound(made: Fit, width: number, height: number) {
  const all = [...made.boxes].map(([id, box]) => ({ id, ...box }));
  for (const box of all) {
    expect(box.w, box.id).toBeGreaterThan(0);
    expect(box.h, box.id).toBeGreaterThan(0);
    expect(box.x, box.id).toBeGreaterThanOrEqual(-0.5);
    expect(box.y, box.id).toBeGreaterThanOrEqual(-0.5);
    expect((box.x + box.w) * made.zoom, box.id).toBeLessThanOrEqual(width + 1);
    expect((box.y + box.h) * made.zoom, box.id).toBeLessThanOrEqual(height + 1);
  }
  all.forEach((a, i) => {
    for (const b of all.slice(i + 1)) {
      const apart = a.x + a.w <= b.x + 0.6 || b.x + b.w <= a.x + 0.6 || a.y + a.h <= b.y + 0.6 || b.y + b.h <= a.y + 0.6;
      expect(apart, `${a.id} over ${b.id}`).toBe(true);
    }
  });
}

describe("spread", () => {
  it("shares by weight, and nobody goes under their least", () => {
    expect(spread(300, [1, 2], [0, 0])).toEqual([100, 200]);
    expect(spread(300, [1, 9], [80, 0])).toEqual([80, 220]);
    expect(spread(100, [1, 1], [150, 50])).toEqual([75, 25]);
  });
});

describe("the uploaded board's placing", () => {
  const board = (n = 12) =>
    page(
      stack({ z: "block", id: "block-a", size: 1, rank: 1 }),
      stack(players("wr", n, { lead: new Set(["wr0", "wr1"]), top: 6 }), players("te", 3, { across: 3 })),
      stack(players("dl", 9, { across: 3 })),
    );

  it("draws everyone once, inside the page, with nothing on top of anything", () => {
    for (const [w, h] of [
      [1424, 786],
      [1264, 686],
      [900, 500],
    ]) {
      const made = fit(board(40), room(w, h));
      sound(made, w, h);
      expect([...made.modes.keys()].sort()).toEqual(
        [...Array.from({ length: 40 }, (_, i) => `wr${i}`), "te0", "te1", "te2", ...Array.from({ length: 9 }, (_, i) => `dl${i}`)].sort(),
      );
    }
  });

  it("sends backups to a number and a name before a starter loses their stats", () => {
    const made = fit(board(40), room(1264, 686));
    expect(made.modes.get("wr0")).toBe("rest");
    expect(made.modes.get("wr1")).toBe("rest");
    expect(made.modes.get("wr39")).toBe("chip");
  });

  it("makes a narrow box taller for a long name that goes under its number, and leaves a wide one as it is (Jed, Dec 30)", () => {
    const heights = (width: number, spare: number) => {
      const made = fit(stack(players("lib", 1, { across: 1, tucks: { lib0: 17 } }), players("ds", 1, { across: 1 })), room(width, 128 + spare));
      return [made.zoom, made.boxes.get("lib0")!.h, made.boxes.get("ds0")!.h];
    };
    expect(heights(108, 17)).toEqual([1, 57, 40]);
    expect(heights(200, 0)).toEqual([1, 40, 40]);
  });

  it("gives a backup a full place when there's room", () => {
    expect(fit(page(players("wr", 8, { top: 2 })), room(900, 700)).modes.get("wr7")).toBe("rest");
  });

  it("grows an open player where they are, beside their teammates when it's wide enough", () => {
    const zone = page(players("wr", 6, { across: 3 }));
    const made = fit(zone, room(620, 700, [{ id: "wr1", side: "home" }]));
    const [left, open, right] = ["wr0", "wr1", "wr2"].map((id) => made.boxes.get(id)!);
    expect(made.modes.get("wr1")).toBe("open");
    expect(open.w).toBeGreaterThan(400);
    expect(open.h).toBeGreaterThanOrEqual(220);
    expect(made.modes.get("wr0")).toBe("beside");
    expect(left.w).toBeGreaterThanOrEqual(86);
    expect(made.modes.get("wr3")).toBe("rest");
    expect(left.y).toBe(open.y);
    expect(right.x).toBeGreaterThan(open.x);
    sound(made, 620, 700);
  });

  it("stays whole with any three open, on a laptop's screen and a much smaller one", () => {
    const zone = board(24);
    const ids = ["wr0", "wr1", "wr9", "wr23", "te1", "dl4", "dl8"];
    for (const [w, h] of [
      [1424, 786],
      [1264, 686],
      [700, 420],
    ])
      for (const a of ids)
        for (const b of ids) {
          if (a === b) continue;
          const open = [a, b, "dl0"].map((id) => ({ id, side: "home" }));
          const made = fit(zone, room(w, h, open, 260));
          sound(made, w, h);
          for (const o of open) expect(made.modes.get(o.id)).toBe("open");
          expect(made.modes.size).toBe(36);
        }
  });

  it("opens a player nobody drew where their team's called ones go", () => {
    const zone = stack({ z: "opens", side: "home", size: 1 }, players("dl", 4));
    const made = fit(zone, room(600, 600, [{ id: "qb", side: "home" }]));
    expect(made.boxes.get("qb")).toMatchObject({ x: 0, y: 0, w: 600, h: 220 });
    expect(fit(zone, room(600, 600)).boxes.get("dl-band")!.y).toBe(0);
    sound(made, 600, 600);
  });

  it("asks for the height of everything it will need", () => {
    const zone = board(24);
    for (const id of ["wr1", "wr23", "te1", "zz"]) {
      const open = [{ id, side: "home" }];
      const asked = asks(zone, { open }, 1424);
      const seen: string[] = [];
      fit(zone, { ...room(1424, 600, open), tall: (which, width) => (seen.push(`${which}@${Math.round(width)}`), { full: 200, least: 60 }) });
      const known = new Set(asked.map(([which, width]) => `${which}@${Math.round(width)}`));
      expect([...new Set(seen)].filter((one) => !known.has(one))).toEqual([]);
    }
  });

  it("stands a formation's players in their spots, with the second string over them", () => {
    const zone = page(players("ol", 5, { across: 5, spots: { labels: ["lt", "lg", "c", "rg", "rt"], behind: ["b0", null, "b2", null, null] }, chips: {} }));
    const made = fit(zone, room(700, 300));
    expect(["ol0", "ol1", "ol2", "ol3", "ol4"].map((id) => made.boxes.get(id)!.x)).toEqual(
      [...["ol0", "ol1", "ol2", "ol3", "ol4"].map((id) => made.boxes.get(id)!.x)].sort((a, b) => a - b),
    );
    expect(made.boxes.get("lt")!.y).toBeLessThan(made.boxes.get("ol0")!.y);
    expect(made.modes.get("b0")).toBe("behind");
    expect(made.boxes.get("b0")!.y).toBe(made.boxes.get("lt")!.y);
  });
});
