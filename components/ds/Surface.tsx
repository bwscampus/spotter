import type { CSSProperties, HTMLAttributes, ReactNode } from "react";

// =============================================================================
// The two plain surfaces of the new look (docs/DESIGN_HANDOFF.md):
//
//   Band  a black strip with a condensed, spaced label. It heads a section.
//   Box   a white box with a 2px ink border. It holds a section.
// =============================================================================

export type BandTone = "ink" | "stamp";

const BAND_TONES: Record<BandTone, string> = {
  ink: "bg-sb-ink text-sb-paper",
  // Only for destructive confirms.
  stamp: "bg-sb-stamp text-white",
};

/**
 * A section band. `teamColor` paints it in a team's own colour: that colour is
 * data from the team, so it arrives as a value and is not a design token.
 */
export function Band({
  tone = "ink",
  teamColor,
  className = "",
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { tone?: BandTone; teamColor?: string; children: ReactNode }) {
  const style: CSSProperties | undefined = teamColor ? { backgroundColor: teamColor, color: "#ffffff" } : undefined;
  return (
    <div
      className={`flex items-center justify-between gap-3 px-3.5 py-2 font-sb-cond text-sm font-bold leading-none tracking-[.08em] ${BAND_TONES[tone]} ${className}`.trim()}
      style={style}
      {...props}
    >
      {children}
    </div>
  );
}

/** A white box. `shadow` adds the hard 6px offset shadow for a box that should stand off the page. */
export function Box({ shadow = false, className = "", ...props }: HTMLAttributes<HTMLDivElement> & { shadow?: boolean }) {
  return <div className={`border-2 border-sb-ink bg-white ${shadow ? "shadow-sb-hard" : ""} ${className}`.trim()} {...props} />;
}
