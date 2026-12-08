import { APP_NAME } from "@/lib/brand";
import { byNumber, type LivePlayer, type LiveTeam } from "@/lib/live/board";
import type { LayoutKey } from "@/lib/live/layouts";
import type { SavedBoard } from "@/lib/live/template";
import { footballRoles } from "@/lib/live/football";
import type { LiveStory } from "@/lib/storylines/types";

// =============================================================================
// Printing a game (SPEC, Print and Sharing; Jed, Dec 6): which players go on
// which sheet. Plain functions, so the pages are tested without a browser.
//
// - The board: a classic spotting board in team colors. 11x17 has both teams
//   side by side; 8.5x11 one team per page. Football splits offense and
//   defense: on 11x17 each sheet pairs the units that face each other (away
//   offense beside home defense, then home offense beside away defense); on
//   8.5x11 each team's offense, then its defense. Special teams go with the
//   offense; a two-way player is on both.
// - The partner sheet: one 8.5x11 page, both rosters and their pinned
//   storylines, to hand a partner in the booth.
// - Every printout carries the footer line (Pro removes it once payments exist).
// =============================================================================

export type PaperSize = "tabloid" | "letter";
/** The announcer's own board (the layout they picked), the classic spotting board, or the partner sheet (Jed, Dec 6). */
export type PrintKind = "mine" | "classic" | "partner";
export type Unit = "offense" | "defense";

/** Every sheet is landscape but the partner sheet. Inches. */
export const PAPER: Record<PaperSize, { label: string; width: number; height: number }> = {
  tabloid: { label: "11 x 17", width: 17, height: 11 },
  letter: { label: "8.5 x 11", width: 11, height: 8.5 },
};
export const PARTNER_PAPER = { width: 8.5, height: 11 };

/** The footer line on every printout (Jed, Dec 6). */
export const PRINT_FOOTER = `Made with ${APP_NAME} · thestatcast.com`;

export interface PrintGame {
  sport: string;
  /** "Kettle Creek Comets at Ashford Glen Falcons". */
  matchup: string;
  /** "Friday, December 11, 7:00 PM", or the date alone. */
  when: string;
  away: LiveTeam;
  home: LiveTeam;
  /** Each side's pinned storylines, in the announcer's order. */
  stories: Record<"home" | "away", LiveStory[]>;
  /** The board the announcer picked for this sport, or null: then there's no "My board" to print. */
  layout: LayoutKey | null;
  /** Their own boards for the sport (Jed, Dec 7), drawn when `layout` is one of them. */
  boards: SavedBoard[];
}

/**
 * The announcer's own board on paper: the sheets, as [team with the ball, the other] for
 * football (one sheet per possession, away first, as the live board opens), else one sheet.
 */
export function layoutSheets(game: Pick<PrintGame, "sport" | "away" | "home">): { away: LiveTeam; home: LiveTeam }[] {
  const both = { away: game.away, home: game.home };
  // The football layouts show the away team's offense first; the second sheet is the same board with the ball turned over.
  return game.sport === "football" ? [both, { away: game.home, home: game.away }] : [both];
}

/** One team's part of a sheet: all of it, or one football unit. */
export interface BoardBlock {
  team: LiveTeam;
  unit: Unit | null;
  players: LivePlayer[];
  /** The team's own pinned storylines (about no one player). */
  teamStories: string[];
  /** Each player's pinned storylines, by player id. */
  playerStories: Record<string, string[]>;
}

export type BoardSheet = { blocks: BoardBlock[] };

/** Which football units a player belongs on: special teams print with the offense; an unknown position too. */
export function unitsOf(position: string): Unit[] {
  const units = new Set(footballRoles(position).map((role) => role.unit));
  const out: Unit[] = [];
  if (units.has("offense") || units.has("special") || units.size === 0) out.push("offense");
  if (units.has("defense")) out.push("defense");
  return out;
}

/** A side's pinned storylines, split into the team's own and each player's. */
export function storiesOf(stories: readonly LiveStory[]): { team: string[]; byPlayer: Record<string, string[]> } {
  const team: string[] = [];
  const byPlayer: Record<string, string[]> = {};
  for (const story of stories) {
    if (story.playerId) (byPlayer[story.playerId] ??= []).push(story.headline);
    else team.push(story.headline);
  }
  return { team, byPlayer };
}

function block(game: PrintGame, side: "home" | "away", unit: Unit | null): BoardBlock {
  const team = game[side];
  const { team: teamStories, byPlayer } = storiesOf(game.stories[side]);
  const players = [...team.players].filter((player) => unit === null || unitsOf(player.position).includes(unit)).sort(byNumber);
  return { team, unit, players, teamStories, playerStories: byPlayer };
}

/** The board's sheets, in print order. */
export function boardSheets(game: PrintGame, size: PaperSize): BoardSheet[] {
  if (game.sport === "football") {
    if (size === "tabloid") {
      return [
        { blocks: [block(game, "away", "offense"), block(game, "home", "defense")] },
        { blocks: [block(game, "home", "offense"), block(game, "away", "defense")] },
      ];
    }
    return (["away", "home"] as const).flatMap((side) => (["offense", "defense"] as const).map((unit) => ({ blocks: [block(game, side, unit)] })));
  }
  if (size === "tabloid") return [{ blocks: [block(game, "away", null), block(game, "home", null)] }];
  return [{ blocks: [block(game, "away", null)] }, { blocks: [block(game, "home", null)] }];
}

/** The partner sheet's two columns: each roster by number, and every pinned storyline of that side. */
export function partnerColumns(game: PrintGame): { team: LiveTeam; players: LivePlayer[]; stories: string[] }[] {
  return (["away", "home"] as const).map((side) => ({
    team: game[side],
    players: [...game[side].players].sort(byNumber),
    stories: game.stories[side].map((story) => story.headline),
  }));
}

/** "Offense", "Defense", or nothing. */
export const unitLabel = (unit: Unit | null) => (unit === "offense" ? "Offense" : unit === "defense" ? "Defense" : null);
