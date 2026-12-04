// =============================================================================
// A team's own storylines and coach line (Jed, Dec 3; 0050): picked up from
// uploads, edited on the team's page, shown on the live screen only when they
// exist. Up to 8 short headlines (BUILD_PROGRESS, answer 11), 120 characters
// each. What the browser sends is checked here before it's saved.
// =============================================================================

// Kept here, not in lib/upload, so the team page never pulls upload code into the browser (TECH_RULES 6).
export const MAX_STORYLINE_CHARS = 120;
export const MAX_TEAM_STORYLINES = 8;
export const MAX_COACH = 80;

export interface TeamNotes {
  coach: string | null;
  storylines: string[];
}

export type TeamNotesPatch = Partial<TeamNotes>;

const tidy = (value: string) => value.replace(/\s+/g, " ").trim();

/**
 * The change the browser asked for, checked: blank storylines are dropped, a
 * blank coach is null. Null when nothing in it can be saved (a wrong type, too
 * many storylines, one too long).
 */
export function cleanTeamNotesPatch(input: unknown): TeamNotesPatch | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  const patch: TeamNotesPatch = {};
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
  return "coach" in patch || "storylines" in patch ? patch : null;
}
