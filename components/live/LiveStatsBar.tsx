/** The feed's score and how fresh its numbers are (Jed, Dec 29). Written by ./liveNumbers.ts, never rendered again. */
export function LiveStatsBar() {
  return (
    <p
      data-live-stats
      aria-label="Live stats"
      className="group flex h-8 items-center gap-4 overflow-hidden border-b border-rule bg-surface px-3 text-body whitespace-nowrap"
    >
      <span data-score className="shrink-0 font-medium tabular-nums" />
      <span data-note className="min-w-0 truncate text-slate group-data-[warn]:font-medium group-data-[warn]:text-warning" />
    </p>
  );
}
