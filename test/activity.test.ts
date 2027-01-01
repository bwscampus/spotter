import { describe, expect, it } from "vitest";
import { POINTS, hasNoActivity, metricLine, periodStart } from "@/lib/activity";

// Made-up times; the browser's zone is the test runner's.
const now = new Date(2026, 11, 2, 15, 0); // Dec 2, 2026, 3:00 PM local
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();

describe("periodStart", () => {
  it("starts YTD on Jan 1 and 1m a month back, at local midnight", () => {
    expect(new Date(periodStart("YTD", now, null))).toEqual(new Date(2026, 0, 1));
    expect(new Date(periodStart("1m", now, null))).toEqual(new Date(2026, 10, 2));
    expect(new Date(periodStart("1w", now, null))).toEqual(new Date(2026, 10, 25));
  });

  it("starts All at the first entry", () => {
    const first = new Date(2025, 4, 1).getTime();
    expect(periodStart("All time", now, first)).toBe(first);
  });
});

describe("metricLine", () => {
  it("totals the period and draws a rising running total", () => {
    const { total, points } = metricLine([{ at: daysAgo(40) }, { at: daysAgo(20) }, { at: daysAgo(3) }], "1m", now);
    expect(total).toBe(2);
    expect(points).toHaveLength(POINTS);
    expect(points[0]).toBe(0);
    expect(points[POINTS - 1]).toBe(2);
    expect(points.every((p, i) => i === 0 || p >= points[i - 1])).toBe(true);
  });

  it("counts an entry's own count (tiles shown in a game)", () => {
    expect(
      metricLine(
        [
          { at: daysAgo(2), count: 48 },
          { at: daysAgo(1), count: 52 },
        ],
        "1w",
        now,
      ).total,
    ).toBe(100);
  });

  it("is flat zero with nothing in the period", () => {
    expect(metricLine([{ at: daysAgo(400) }], "1m", now)).toEqual({ total: 0, points: Array(POINTS).fill(0) });
  });
});

describe("hasNoActivity", () => {
  it("is true only when nothing was ever made or called", () => {
    const none = { gamesCreated: [], gamesCalled: [], tilesShown: [], teamsCreated: [] };
    expect(hasNoActivity(none)).toBe(true);
    expect(hasNoActivity({ ...none, teamsCreated: [{ at: daysAgo(1) }] })).toBe(false);
  });
});
