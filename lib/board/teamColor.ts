import type { CSSProperties } from "react";
import { contrastOnWhite, slabInk } from "@/lib/game/colors";
import type { BoardTeam } from "./types";

// =============================================================================
// A team's colour on the board. It is data that comes with the team, so it is
// written as a style value, never as a design token. A team with no colour
// saved gets a plain dark one.
// =============================================================================

const INK = "#1A1917";
/** Home and away when no colour was saved: both dark, so white text reads on either. */
const FALLBACK = { H: "#1A1917", A: "#5C564B" } as const;
/** Text in a team's colour needs this much contrast on a white box. A pale colour falls back to ink. */
const MIN_TEXT_CONTRAST = 4.5;

export function teamColor(team: BoardTeam): string {
  return team.color ?? FALLBACK[team.side];
}

/** A band or header filled with the team's colour, with whichever ink reads on it. */
export function teamFill(team: BoardTeam): CSSProperties {
  const color = teamColor(team);
  return { backgroundColor: color, color: slabInk(color) };
}

/**
 * The jersey number block. A starter's is filled with the team colour; anyone
 * else's is white with the colour as an outline (docs/SPEC.md section 7).
 */
export function numberBlock(team: BoardTeam, filled: boolean): CSSProperties {
  const color = teamColor(team);
  if (filled) return { backgroundColor: color, color: slabInk(color) };
  const readable = contrastOnWhite(color) >= MIN_TEXT_CONTRAST;
  return { backgroundColor: "#FFFFFF", color: readable ? color : INK, boxShadow: `inset 0 0 0 .1em ${color}` };
}

/** A thin line in the team's colour around its boxes. */
export function teamLine(team: BoardTeam): CSSProperties {
  return { borderColor: teamColor(team) };
}
