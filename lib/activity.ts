// =============================================================================
// Home's "Your activity" (SPEC, Home Screen; Jed, Dec 2): games created, games
// called, tiles shown and teams created over a period, each as a big number
// (the period's total) over a small line of the running total. Plain
// functions, run in the browser so periods start at the announcer's own
// midnight. Counts only: an entry is a time and how many it adds.
// =============================================================================

export const PERIODS = ["1w", "1m", "6m", "1y", "YTD", "All time"] as const;
export type Period = (typeof PERIODS)[number];
export const DEFAULT_PERIOD: Period = "1m";

/** Something that happened: when, and how many it counts for (a game called with 40 tiles shown counts 40). */
export type Entry = { at: string; count?: number };

export type MetricKey = "gamesCreated" | "gamesCalled" | "tilesShown" | "teamsCreated";
export type Activity = Record<MetricKey, Entry[]>;

export const METRICS: readonly { key: MetricKey; label: string }[] = [
  { key: "gamesCreated", label: "Games created" },
  { key: "gamesCalled", label: "Games called" },
  { key: "tilesShown", label: "Tiles shown" },
  { key: "teamsCreated", label: "Teams created" },
];

/** How many points each line has: enough to read as a line, few enough to stay quiet. */
export const POINTS = 30;

/** When a period starts, in the browser's own time zone. "All time" starts at the first entry (or now, with none). */
export function periodStart(period: Period, now: Date, first: number | null): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  switch (period) {
    case "1w":
      d.setDate(d.getDate() - 7);
      return d.getTime();
    case "1m":
      d.setMonth(d.getMonth() - 1);
      return d.getTime();
    case "6m":
      d.setMonth(d.getMonth() - 6);
      return d.getTime();
    case "1y":
      d.setFullYear(d.getFullYear() - 1);
      return d.getTime();
    case "YTD":
      return new Date(now.getFullYear(), 0, 1).getTime();
    case "All time":
      return Math.min(first ?? now.getTime(), now.getTime());
  }
}

/** The period's total and the running total at POINTS even steps from its start to now. */
export function metricLine(entries: readonly Entry[], period: Period, now: Date): { total: number; points: number[] } {
  const times = entries.map((e) => ({ t: Date.parse(e.at), n: e.count ?? 1 })).filter((e) => Number.isFinite(e.t));
  const first = times.length ? Math.min(...times.map((e) => e.t)) : null;
  const start = periodStart(period, now, first);
  const end = now.getTime();
  const inside = times.filter((e) => e.t >= start && e.t <= end).sort((a, b) => a.t - b.t);
  const total = inside.reduce((sum, e) => sum + e.n, 0);
  const points: number[] = [];
  const span = Math.max(end - start, 1);
  let i = 0;
  let running = 0;
  for (let step = 0; step < POINTS; step++) {
    const at = start + (span * step) / (POINTS - 1);
    while (i < inside.length && inside[i].t <= at) running += inside[i++].n;
    points.push(running);
  }
  return { total, points };
}

/** Nothing to chart yet: no game created or called and no team, ever. */
export function hasNoActivity(activity: Activity): boolean {
  return activity.gamesCreated.length === 0 && activity.gamesCalled.length === 0 && activity.teamsCreated.length === 0;
}
