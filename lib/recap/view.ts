// =============================================================================
// The Post-Game Screen's data as the page draws it (SPEC, Post-Game Screen;
// Jed, Dec 5). Plain types and words, so the lists and their lines are tested
// without a browser.
// =============================================================================

export interface RecapPlayer {
  id: string;
  /** The team's page holds the player, so a typed pronunciation is saved there. */
  teamId: string;
  /** The team's short name, as said in a booth: "Falcons". */
  team: string;
  jersey: string | null;
  first: string | null;
  last: string;
  /** How the announcer says it, when one is saved ("shih-BIL-skee"). */
  pronunciation: string | null;
}

export interface RecapTeam {
  name: string;
  score: number | null;
}

export interface SaidRow {
  player: RecapPlayer;
  count: number;
}

export interface MissedRow {
  player: RecapPlayer;
  /** The mic wrote something close to the name and no tile opened. */
  heldBack: number;
  /** A tile voice opened that was closed within 2 seconds, or with the close key. */
  closedFast: number;
  /** Opened by hand, and never by voice. */
  tapped: number;
}

export interface RecapView {
  gameId: string;
  startsAt: string | null;
  gameDate: string | null;
  /** In the order Games names them: away then home, or Team 1 then Team 2 at a neutral site. */
  teams: readonly [RecapTeam, RecapTeam];
  joiner: "at" | "vs.";
  /** False for a game ended before recaps were kept. */
  saved: boolean;
  tiles: number;
  /** The most-named players, most first: at most SAID_SHOWN. */
  said: SaidRow[];
  /** Most missed first. */
  missed: MissedRow[];
  /** Teams whose names are gone from this recap: the roster was uploaded again since the game, or the team was deleted. */
  dropped: DroppedTeam[];
}

export interface DroppedTeam {
  /** The team's short name ("Comets"), or its school when the team is gone. */
  team: string;
  why: "uploaded" | "deleted";
}

/** Why a team's names aren't on an old recap (Jed, Dec 5: a team's next upload drops them). */
export function droppedLine({ team, why }: DroppedTeam): string {
  return why === "deleted" ? `${team} was deleted, so its names aren’t kept.` : `The ${team} roster was uploaded again, so its names aren’t kept.`;
}

/** Names said most: the top five, both teams together (Jed, Dec 5). */
export const SAID_SHOWN = 5;
/** Missed or unsure: five at first, then "Show all" (Jed, Dec 5). */
export const MISSED_SHOWN = 5;

export function playerName(player: Pick<RecapPlayer, "first" | "last">): string {
  return player.first ? `${player.first} ${player.last}` : player.last;
}

const times = (count: number) => (count === 1 ? "once" : count === 2 ? "twice" : `${count} times`);

/** How often a player was missed, every reason together: the list's order. */
export function missCount(row: Pick<MissedRow, "heldBack" | "closedFast" | "tapped">): number {
  return row.heldBack + row.closedFast + row.tapped;
}

/**
 * Why a player is on the missed list, in the announcer's words and on one
 * line: the reason that happened most ("Almost opened 3 times"). On a tie, a
 * held-back name comes first, since a pronunciation fixes it.
 */
export function reasonLine(row: Pick<MissedRow, "heldBack" | "closedFast" | "tapped">): string {
  const most = Math.max(row.heldBack, row.closedFast, row.tapped);
  if (most <= 0) return "";
  if (row.heldBack === most) return `Almost opened ${times(most)}`;
  if (row.closedFast === most) return `Closed right away ${times(most)}`;
  return `Opened by hand ${times(most)}`;
}
