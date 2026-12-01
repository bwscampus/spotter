import { TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The spec's "simple graph (just a linear piecewise function)": one line, no axes.
 * Decorative: the number beside it carries the meaning.
 */
export function Sparkline({ points, width = 180, height = 44, className }: { points: number[]; width?: number; height?: number; className?: string }) {
  const max = Math.max(...points, 1);
  const step = points.length > 1 ? width / (points.length - 1) : width;
  const line = points.map((p, i) => `${(i * step).toFixed(1)},${(height - 4 - (p / max) * (height - 8)).toFixed(1)}`).join(" ");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className={cn("block stroke-signal", className)}>
      <polyline points={line} fill="none" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Information more than eight days old (SPEC, Teams): an orange warning sign that
 * says how old it is on hover or focus. The words are always in the page for
 * screen readers.
 */
export function StaleWarning({ days }: { days: number }) {
  const text = `${days} days old. May not be up to date.`;
  return (
    <span className="group relative inline-flex">
      <button type="button" className="inline-flex size-12 items-center justify-center rounded-pill text-warning" aria-label={text}>
        <TriangleAlert aria-hidden="true" className="size-5" />
      </button>
      <span
        role="tooltip"
        className="frosted-strong pointer-events-none absolute bottom-full left-1/2 mb-1 -translate-x-1/2 rounded-md px-4 py-2 whitespace-nowrap text-ink opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100"
      >
        {text}
      </span>
    </span>
  );
}
