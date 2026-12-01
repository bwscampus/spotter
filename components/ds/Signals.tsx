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
