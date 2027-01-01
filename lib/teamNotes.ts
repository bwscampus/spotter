import { MAX_CARDS, type TeamCard } from "./yourBoard/contents";

// =============================================================================
// A team's own color, storylines and coach line (Jed, Dec 3 and 29; 0050), and the
// boxes its files had (0062): picked up from uploads, edited on the team's page
// (a box can only be removed), shown on the live screen only when they exist. Up to 8 short headlines (BUILD_PROGRESS, answer 11), 120 characters
// each. What the browser sends is checked here before it's saved.
// =============================================================================

// Kept here, not in lib/upload, so the team page never pulls upload code into the browser (TECH_RULES 6).
export const MAX_STORYLINE_CHARS = 120;
export const MAX_TEAM_STORYLINES = 8;
export const MAX_COACH = 80;

export interface TeamNotes {
  /** "#rrggbb", or null: never guessed (Jed, Dec 29), so the announcer picks it. */
  color: string | null;
  coach: string | null;
  storylines: string[];
  /** The headed boxes its files had: team stats, score by quarter, the coach's record (0062). Read from uploads, never typed. */
  cards: TeamCard[];
}

export type TeamNotesPatch = Partial<Pick<TeamNotes, "color" | "coach" | "storylines">> & {
  /** One of `cards` to take off: its place in the list, and its title, so a list that changed meanwhile loses nothing else. */
  removeCard?: { at: number; title: string };
};

/** "#rrggbb" in lowercase, or null for anything else. */
export const cleanColor = (value: unknown): string | null => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null);

const tidy = (value: string) => value.replace(/\s+/g, " ").trim();

/**
 * The change the browser asked for, checked: blank storylines are dropped, a
 * blank coach is null, a color is "#rrggbb" or null. Null when nothing in it can be saved (a wrong type, too
 * many storylines, one too long).
 */
export function cleanTeamNotesPatch(input: unknown): TeamNotesPatch | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const patch: TeamNotesPatch = {};
  if ("color" in raw) {
    const color = cleanColor(raw.color);
    if (raw.color !== null && !color) return null;
    patch.color = color;
  }
  if ("coach" in raw) {
    if (raw.coach !== null && typeof raw.coach !== "string") return null;
    const coach = raw.coach === null ? "" : tidy(raw.coach);
    if (coach.length > MAX_COACH) return null;
    patch.coach = coach || null;
  }
  if ("storylines" in raw) {
    if (!Array.isArray(raw.storylines) || raw.storylines.some((line) => typeof line !== "string")) return null;
    const lines = (raw.storylines as string[]).map(tidy).filter(Boolean);
    if (lines.length > MAX_TEAM_STORYLINES || lines.some((line) => line.length > MAX_STORYLINE_CHARS)) return null;
    patch.storylines = lines;
  }
  if ("removeCard" in raw) {
    const { at, title } = (raw.removeCard ?? {}) as Record<string, unknown>;
    if (!Number.isInteger(at) || (at as number) < 0 || (at as number) >= MAX_CARDS || typeof title !== "string") return null;
    patch.removeCard = { at: at as number, title };
  }
  return Object.keys(patch).length ? patch : null;
}
