import { numberSport, type SeasonNumbers } from "@/lib/cards/sportStats";
import type { ImportFormat, ReadRoute } from "@/lib/rosters/types";

/**
 * What a stats sheet is read into. Football is numbers on the 9.2 stat keys,
 * and since Nov 2 basketball and volleyball are numbers on their own keys
 * (lib/cards/sportStats.ts); every other sport is up to three written lines.
 * docs/V3_DEFINITION.md 6.4.
 */
export type StatsKind = "numbers" | "lines";

export function statsKindFor(sport: string | null | undefined): StatsKind {
  return numberSport(sport) !== null ? "numbers" : "lines";
}

/** A player already saved on the roster. The id is what set_season_stats writes to. */
export interface StatsPlayer {
  id: string;
  jersey: string | null;
  last_name: string;
}

/** How a stats row names its player. Everything the matcher needs, and nothing else. */
export interface BlockIdentity {
  jersey: string | null;
  last_name: string;
}

/** One player's numbers, on their sport's keys, as Claude read them off the sheet. */
export interface NumberBlock extends BlockIdentity {
  stats: SeasonNumbers;
}

/** One player's lines, as Claude wrote them from the sheet. */
export interface LineBlock extends BlockIdentity {
  lines: string[];
}

/** What POST /api/stats/extract returns. No file bytes, no sheet text. */
export type StatsExtractResponse = {
  warnings: string[];
  /** The roster Claude was shown, so the browser matches against the same list. */
  roster: StatsPlayer[];
  format: ImportFormat;
  route: ReadRoute;
  /** Pages for a PDF, images for an image import, 0 otherwise. */
  pages: number;
  /** The team's sport, so the review knows whose keys and labels the numbers are on. Absent from a server before Nov 2: football. */
  sport?: string | null;
  /** The team the sheet's header names ("Harbor Prep JV Football"), or null. Absent from a server before build phase 7b. */
  team?: string | null;
} & ({ kind: "numbers"; blocks: NumberBlock[] } | { kind: "lines"; blocks: LineBlock[] });

/** Whether a 200 body from POST /api/stats/extract is a stats read: the stats page and the team page's Stats box both check. */
export function isStatsExtractResponse(body: unknown): body is StatsExtractResponse {
  if (typeof body !== "object" || body === null) return false;
  const candidate = body as { blocks?: unknown; roster?: unknown; kind?: unknown };
  return Array.isArray(candidate.blocks) && Array.isArray(candidate.roster) && (candidate.kind === "numbers" || candidate.kind === "lines");
}
