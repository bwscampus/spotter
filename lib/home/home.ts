import { templateFor } from "@/lib/board/layout";
import type { TemplateId } from "@/lib/board/types";
import { canStart, draftStatus, type Draft, type DraftStatus } from "@/lib/game/drafts";
import { daysBetween } from "@/lib/game/staleStats";
import type { TeamSummary } from "@/lib/rosters/types";
import { TEMPLATE_CHOICES } from "@/lib/setup/choices";

// =============================================================================
// What Home shows (docs/SPEC.md sections 3 and 9, design: A-Home), worked out
// from the account's own teams, drafts and games. Pure, so the page, the
// tests and the browser all agree.
//
//   New user      a checklist, until the first real game is called.
//   Returning     the next game and what is left to do for it, the games to
//                 come, the teams, and the last game.
// =============================================================================

export type ItemState = "done" | "next" | "later";

export interface ChecklistItem {
  id: "account" | "first_team" | "second_team" | "names" | "game" | "call";
  title: string;
  detail: string;
  state: ItemState;
  /** The button on the next item, or what a later one waits for ("After upload"). */
  action: { label: string; href?: string };
}

type HomeTeam = Pick<TeamSummary, "id" | "school" | "sport" | "missingPronunciations">;

export interface ChecklistInput {
  /** Setup was finished or skipped. */
  onboarded: boolean;
  teams: readonly HomeTeam[];
  /** Drafts still to come (any date), so a game already made counts. */
  drafts: readonly Pick<Draft, "id" | "booth">[];
  /** Where the soonest draft opens, for the last step. */
  nextDraftHref: string | null;
  /** False when the games couldn't be read: the steps that depend on them then say so instead of guessing. */
  draftsLoaded?: boolean;
}

/** The team with the most names to check, for "Check pronunciations". Null when every name has one. */
export function teamToCheck(teams: readonly HomeTeam[]): HomeTeam | null {
  let worst: HomeTeam | null = null;
  for (const team of teams) {
    if ((team.missingPronunciations ?? 0) > 0 && (!worst || (team.missingPronunciations ?? 0) > (worst.missingPronunciations ?? 0))) worst = team;
  }
  return worst;
}

/**
 * The six steps to a first game (the design's list; the spec's three are
 * inside it). Each is done or not from the account's data, the first one not
 * done is "next" and gets the button, and the rest wait.
 */
export function checklist(input: ChecklistInput): ChecklistItem[] {
  const toCheck = teamToCheck(input.teams);
  const rows: Array<Omit<ChecklistItem, "state" | "action"> & { done: boolean; next: { label: string; href: string }; later: string }> = [
    {
      id: "account",
      title: "Set up your account",
      detail: "Sports, seat and default board are saved.",
      done: input.onboarded,
      next: { label: "Finish setup", href: "/setup" },
      later: "",
    },
    {
      id: "first_team",
      title: "Add your first team",
      detail: "Upload a roster, plus stats and schedule if you have them.",
      done: input.teams.length >= 1,
      next: { label: "Add team", href: "/teams/new" },
      later: "Next",
    },
    {
      id: "second_team",
      title: "Add the other team",
      detail: "Same thing for the opponent.",
      done: input.teams.length >= 2,
      next: { label: "Add team", href: "/teams/new" },
      later: "Next",
    },
    {
      id: "names",
      title: "Check pronunciations",
      detail: "Flagged names show up first. Ask the coach if you're unsure.",
      // Only once both teams are in: a game has two rosters to check, and no teams is not "every name checked".
      done: input.teams.length >= 2 && toCheck === null,
      next: { label: "Check names", href: toCheck ? `/teams/${encodeURIComponent(toCheck.id)}` : "/teams" },
      later: "After upload",
    },
    {
      id: "game",
      title: "Create the game",
      detail: "Pick both teams and choose a template.",
      done: input.drafts.length > 0,
      next: { label: "Create game", href: "/games/new" },
      later: "After teams",
    },
    {
      id: "call",
      title: "Mic check and call it",
      detail: "A quick mic check before kickoff, then the live board.",
      // Calling a game ends the checklist: Home turns into the returning view.
      done: false,
      next: { label: "Open game", href: input.nextDraftHref ?? "/games" },
      later: "Game day",
    },
  ];
  let found = false;
  // Games that couldn't be read are neither made nor missing.
  const unknown = new Set<ChecklistItem["id"]>(input.draftsLoaded === false ? ["game", "call"] : []);
  return rows.map(({ done, next, later, ...row }) => {
    if (unknown.has(row.id)) return { ...row, state: "later" as const, action: { label: "Couldn't load" } };
    if (done) return { ...row, state: "done" as const, action: { label: "" } };
    if (!found) {
      found = true;
      return { ...row, state: "next" as const, action: next };
    }
    return { ...row, state: "later" as const, action: { label: later } };
  });
}

/** "In 4 days", "Tomorrow", "Today", or null for a date that has passed or can't be read. */
export function untilText(gameDate: string, today: string): string | null {
  const days = daysBetween(today, gameDate);
  if (days === null || days < 0) return null;
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

/** The board a game will open in: the account's choice for its sport, else the sport's default. "F1 Position boxes". */
export function boardLabel(sport: string | null, chosen: TemplateId | null): string {
  const code = templateFor(sport, chosen);
  const choice = [...TEMPLATE_CHOICES.football, ...TEMPLATE_CHOICES.basketball].find((each) => each.code === code);
  return choice ? `${choice.code} ${choice.name}` : code;
}

export type PrepTone = "ok" | "warn" | "stop" | "quiet";

export interface PrepRow {
  label: string;
  value: string;
  tone: PrepTone;
  /** Where to fix it, when there is something to fix. */
  href?: string;
}

/**
 * What is left to do for one game, row by row (design: A-Home's next game).
 * Storylines are not a row until build phase 8 makes them.
 */
export function prepRows(draft: Draft, teams: readonly Pick<TeamSummary, "id" | "statsAsOf" | "hasStats" | "missingPronunciations">[], today: string): PrepRow[] {
  const status = draftStatus(draft, teams, today);
  const rows: PrepRow[] = [];
  const team = (id: string | null) => (id ? teams.find((each) => each.id === id) : undefined);
  const sides = [team(draft.awayId), team(draft.homeId)];

  if (status.kind === "needs_team") {
    rows.push({ label: "Rosters and stats", value: `NEEDS THE ${status.side.toUpperCase()} TEAM`, tone: "stop", href: draft.booth ? undefined : "/teams/new" });
  } else if (draft.booth) {
    rows.push({ label: "Rosters and stats", value: "THE HOST'S", tone: "ok" });
  } else {
    const withStats = sides.filter((side) => side?.hasStats).length;
    rows.push(
      status.kind === "stale"
        ? { label: "Rosters and stats", value: status.text.toUpperCase(), tone: "warn" }
        : { label: "Rosters and stats", value: withStats === 2 ? "✓ BOTH TEAMS" : "✓ ROSTERS · NO STATS", tone: withStats === 2 ? "ok" : "quiet" },
    );
  }

  if (!draft.booth && status.kind !== "needs_team") {
    const missing = sides.reduce((sum, side) => sum + (side?.missingPronunciations ?? 0), 0);
    const worst = sides.filter((side): side is NonNullable<typeof side> => Boolean(side)).sort((a, b) => (b.missingPronunciations ?? 0) - (a.missingPronunciations ?? 0))[0];
    rows.push(
      missing === 0
        ? { label: "Pronunciations", value: "✓ ALL SET", tone: "ok" }
        : { label: "Pronunciations", value: `${missing} MISSING · FIX`, tone: "warn", href: worst ? `/teams/${encodeURIComponent(worst.id)}` : undefined },
    );
  }

  rows.push({ label: "Mic check", value: draft.gameDate === today ? "TODAY" : "GAME DAY", tone: "quiet" });
  return rows;
}

/** Start opens the mic check (Jed, Nov 30), any day, once both teams are in. */
export function startable(draft: Draft, teams: readonly Pick<TeamSummary, "id" | "statsAsOf">[], today: string): boolean {
  return canStart(draftStatus(draft, teams, today));
}

/**
 * What "Upcoming games" lists, soonest first: the drafts still to come, and
 * after them any whose date has passed but were never started (the old Home
 * kept those too; they are deleted 14 days after their date).
 */
export function upcoming(drafts: readonly Draft[], today: string): Draft[] {
  const byDate = (a: Draft, b: Draft) => a.gameDate.localeCompare(b.gameDate);
  return [...drafts.filter((draft) => draft.gameDate >= today).sort(byDate), ...drafts.filter((draft) => draft.gameDate < today).sort(byDate).reverse()];
}

/** The prep column for one row of "Upcoming games". */
export function prepTag(draft: Draft, teams: readonly Pick<TeamSummary, "id" | "statsAsOf" | "school" | "missingPronunciations">[], today: string): { text: string; tone: PrepTone } {
  if (draft.gameDate < today) return { text: "DATE PASSED", tone: "quiet" };
  const status: DraftStatus = draftStatus(draft, teams, today);
  if (status.kind === "needs_team") return { text: `NEEDS ${status.side.toUpperCase()} TEAM`, tone: "stop" };
  if (status.kind === "stale") return { text: status.text.toUpperCase(), tone: "warn" };
  if (draft.booth) return { text: "READY", tone: "ok" };
  const missing = [draft.awayId, draft.homeId].reduce((sum, id) => sum + (teams.find((team) => team.id === id)?.missingPronunciations ?? 0), 0);
  return missing > 0 ? { text: `${missing} TO FIX`, tone: "warn" } : { text: "READY", tone: "ok" };
}
