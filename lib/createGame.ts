import { sportLabel } from "@/lib/rosters/types";
import { searchTeams, teamName, type TeamRow } from "@/lib/teams";

// =============================================================================
// The Create Game screen (SPEC, Create Game; Jed, Dec 2), as plain functions:
// which teams a line suggests, the warning for two sports, the lines' labels
// and the start time's wording. Tested without a browser.
// =============================================================================

export type Slot = "home" | "away";

export type GameTeam = Pick<TeamRow, "id" | "school" | "mascot" | "sport" | "season" | "color">;

/** Home and Away, or Team 1 and Team 2 at a neutral site (Jed, Dec 2). */
export function slotLabel(slot: Slot, neutral: boolean): string {
  if (neutral) return slot === "home" ? "Team 1" : "Team 2";
  return slot === "home" ? "Home" : "Away";
}

/**
 * What a line suggests. Typing finds any team. Before anything is typed, once
 * the other line has a team, only teams of its sport (Jed, Dec 2). The other
 * line's team is never offered: a team can't play itself.
 */
export function suggestTeams<T extends GameTeam>(teams: readonly T[], query: string, other: GameTeam | null): T[] {
  const choices = other ? teams.filter((team) => team.id !== other.id) : [...teams];
  if (query.trim()) return searchTeams(choices, query);
  return other ? choices.filter((team) => team.sport === other.sport) : choices;
}

/** What a line says when nothing it can offer matches: a team that's on the other line isn't missing, it's taken. `next`: what to do about a missing one. */
export function noMatch(query: string, other: GameTeam | null, otherLabel: string, next = ""): string {
  return other && searchTeams([other], query).length > 0
    ? `${teamName(other)} is already in ${otherLabel}. Pick another team.`
    : `No team matches “${query.trim()}”. ${next}`.trim();
}

/** "Different sport from Home (Basketball)." when the two teams play different sports, else null. */
export function sportWarning(team: GameTeam | null, other: GameTeam | null, otherSlot: Slot, neutral: boolean): string | null {
  if (!team || !other || team.sport === other.sport) return null;
  return `Different sport from ${slotLabel(otherSlot, neutral)} (${sportLabel(other.sport)}).`;
}

/**
 * The line a drop box is shown for (Jed, Dec 30): the one "Add a team" was
 * picked in, else the one still empty once the other has a team, else Home on
 * an account with no teams at all. Null: nothing to add, or nothing picked yet.
 */
export function slotToAdd({ home, away, adding, teams }: { home: GameTeam | null; away: GameTeam | null; adding: Slot | null; teams: number }): Slot | null {
  if (adding) return adding;
  if (home && !away) return "away";
  if (away && !home) return "home";
  return !home && !away && teams === 0 ? "home" : null;
}

/** The words over that drop box: what's missing, and that a team already here can be picked instead. */
export function addTeamLine({
  slot,
  home,
  away,
  teams,
  neutral,
  gone = false,
}: {
  slot: Slot;
  home: GameTeam | null;
  away: GameTeam | null;
  teams: readonly GameTeam[];
  neutral: boolean;
  /** A scheduled game's team that was deleted, not one that was never picked. */
  gone?: boolean;
}): string {
  const other = slot === "home" ? away : home;
  if (gone) return `This game's ${neutral ? slotLabel(slot, neutral) : slot + " team"} was deleted. Pick another above, or add it here.`;
  if (!other) return teams.length === 0 ? "A game needs two teams. Add the first one." : `Add the ${slotLabel(slot, neutral).toLowerCase()} team.`;
  const more = teams.some((team) => team.id !== other.id && team.sport === other.sport);
  return more ? "Pick the other team above to start, or add it here." : "Add the other team to start.";
}

export { teamName };

/** "Fri, Dec 4, 7:00 PM": a start time as the announcer reads it, in their own time zone. */
export function startLabel(at: Date, timeZone?: string): string {
  const day = at.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone });
  const time = at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone });
  return `${day}, ${time}`;
}

/** "Central Time" from "America/Chicago", for the small note beside the time. Falls back to the zone's id. */
export function zoneLabel(timeZone: string, at: Date = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longGeneric" }).formatToParts(at).find((p) => p.type === "timeZoneName");
    return part?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}
