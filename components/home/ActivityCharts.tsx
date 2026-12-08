"use client";

import { useId, useMemo, useState } from "react";
import { Sparkline } from "@/components/ds/Signals";
import { LineTabs } from "@/components/ds/Tabs";
import { useTimeZone } from "@/components/games/GamesList";
import { DEFAULT_PERIOD, METRICS, PERIODS, hasNoActivity, metricLine, type Activity, type Period } from "@/lib/activity";
import { cn } from "@/lib/utils";

/**
 * "Your activity" (SPEC, Home Screen; Jed, Dec 2): games created, games
 * called, tiles shown and teams created, each a period total over a small
 * running-total line, with 1w to All time (1m first). One friendly line when
 * there's nothing yet. "large": the profile window's Analytics, two across
 * and wider lines.
 */
export function ActivityCharts({ activity, now, size = "small" }: { activity: Activity; now: number; size?: "small" | "large" }) {
  const id = useId();
  const timeZone = useTimeZone();
  const [period, setPeriod] = useState<Period>(DEFAULT_PERIOD);
  const empty = hasNoActivity(activity);
  // Periods start at the browser's own midnight, so the lines wait for the browser (the server's zone may differ).
  const lines = useMemo(
    () => (timeZone ? METRICS.map((metric) => ({ ...metric, ...metricLine(activity[metric.key], period, new Date(now)) })) : null),
    [activity, period, now, timeZone],
  );
  const large = size === "large";

  return (
    <section aria-labelledby={id}>
      <div className="flex flex-wrap items-end justify-between gap-6">
        <h2 id={id} className="text-title font-light">
          Your activity
        </h2>
        {empty ? null : <LineTabs options={PERIODS} value={period} onChange={setPeriod} label="Time period" />}
      </div>
      {empty ? (
        <p className="mt-4 text-slate">Your numbers show up here once you&rsquo;ve made a team and a game.</p>
      ) : (
        <dl className={cn("mt-block grid gap-x-12 gap-y-block", large ? "grid-cols-2" : "grid-cols-2 md:grid-cols-4")}>
          {(lines ?? METRICS.map((metric) => ({ ...metric, total: null, points: null }))).map((line) => (
            <div key={line.key} className="flex flex-col">
              <dt className="order-2 mt-1 text-slate">{line.label}</dt>
              <dd className={cn("order-1 min-h-[1.25em] font-light tabular-nums", large ? "text-display" : "text-heading")}>
                {line.total?.toLocaleString("en-US")}
              </dd>
              <dd className={cn("order-3 mt-3", large ? "h-16" : "h-10")} aria-hidden="true">
                {line.points ? <Sparkline points={line.points} width={large ? 260 : 180} height={large ? 64 : 40} /> : null}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
