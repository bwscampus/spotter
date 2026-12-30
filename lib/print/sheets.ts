import { APP_NAME } from "@/lib/brand";
import { byNumber, type LivePlayer, type LiveTeam } from "@/lib/live/board";
import type { LayoutKey } from "@/lib/live/layouts";
import { cutFrom, cutKey, type TeamOrders } from "@/lib/live/prep/order";
import { hasPrepBoard, inOrder, startingSections, stillOn, type Placed } from "@/lib/live/prep/sections";
import { playerNumbers, type StatTable } from "@/lib/live/prep/stats";
import type { SavedBoard } from "@/lib/live/template";
import { boardOf, storiesOn, type LiveStory, type RailStory } from "@/lib/storylines/types";

// =============================================================================
// Printing a game (SPEC, Print and Sharing; Jed, Dec 22): who and what goes on
// which page. Plain functions, so the pages are tested without a browser.
//
// - The board: Letter, landscape, always one page per team, in the view and
//   order the announcer left it in, with every pinned storyline numbered across
//   the top, the matchup, and every player's stats and notes showing at once.
//   Offensive linemen print too: paper can't open one when he's called.
// - An uploaded board of their own prints as its own design.
// - The partner sheet: one upright page, both rosters and their pinned
//   storylines, to hand a partner in the booth.
// - Every printout carries the footer line (Pro may leave it off).
// =============================================================================

/** The announcer's own board (built in or uploaded), or the partner sheet. */
export type PrintKind = "mine" | "partner";

/** US Letter, in inches: the board on its side, the partner sheet upright. */
export const BOARD_PAPER = { width: 11, height: 8.5 };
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
  /** Every pinned storyline, in the announcer's order. */
  rail: RailStory[];
  /** The same, by side, for the partner sheet and an uploaded board. */
  stories: Record<"home" | "away", LiveStory[]>;
  /** Where the announcer dragged players in this game. */
  orders: TeamOrders;
  /** The board they last used for this sport; null is the built-in one in Boxes. */
  layout: LayoutKey | null;
  /** Their own boards for the sport (Jed, Dec 7), drawn when `layout` is one of them. */
  boards: SavedBoard[];
}

/** The game without the storylines taken off its board (Jed, Dec 30), so paper has what the screen has. Players are left out as each page is made. */
export function asLeft(game: PrintGame): PrintGame {
  const cut = { away: cutFrom(game.orders.away), home: cutFrom(game.orders.home) };
  if (!cut.away.size && !cut.home.size) return game;
  const rail = game.rail.filter((story) => !cut[boardOf(story)].has(cutKey(story.key)));
  // A storyline about both teams is in both lists, and kept with the side its board is on.
  const on = new Set(rail.map((story) => story.key));
  const known = new Set(game.rail.map((story) => story.key));
  const kept = (side: "home" | "away") => game.stories[side].filter((story) => on.has(story.key) || !known.has(story.key));
  return { ...game, rail, stories: { home: kept("home"), away: kept("away") } };
}

/**
 * An uploaded board on paper: the sheets, as [team with the ball, the other] for
 * football (one sheet per possession, away first, as the live board opens), else one sheet.
 */
export function layoutSheets(game: Pick<PrintGame, "sport" | "away" | "home">): { away: LiveTeam; home: LiveTeam }[] {
  const both = { away: game.away, home: game.home };
  return game.sport === "football" ? [both, { away: game.home, home: game.away }] : [both];
}

/** One player on the page. */
export interface PrintPlayer {
  id: string;
  player: LivePlayer;
  position: string;
  /** Their place in the batting or serving order. */
  spot: number | null;
  tables: StatTable[];
  /** Season numbers that fit no table ("34 GP"). */
  other: string | null;
  /** Their pinned storylines, with each one's number in the list at the top. */
  stories: { number: number; headline: string }[];
  notes: string[];
}

export interface PrintSection {
  key: string;
  name: string;
  /** Starters, the batting order and the like: their badges are filled. */
  first: boolean;
  players: PrintPlayer[];
}

/** Every number the player has, for a sport on the number rows. */
function everyStat(player: LivePlayer): StatTable[] {
  const stats = [...player.lead, ...player.more];
  if (stats.length === 0) return [];
  return [{ cols: stats.map((stat) => ({ label: stat.label, scoring: false })), rows: [{ name: "Season", cells: stats.map((stat) => stat.value) }] }];
}

/** One team's page: its sections in the saved order, each player with all their stats. */
export function teamPage(game: Pick<PrintGame, "sport" | "away" | "home" | "rail" | "orders">, side: "home" | "away"): PrintSection[] {
  const team = game[side];
  const storiesOf = (id: string) =>
    storiesOn(game.rail, side).flatMap((story, i) => (story.playerId === id ? [{ number: i + 1, headline: story.headline }] : []));
  if (!hasPrepBoard(game.sport)) {
    const players = [...stillOn(team.players, game.orders[side])].sort(byNumber).map((player): PrintPlayer => ({
      id: player.id,
      player,
      position: player.position,
      spot: null,
      tables: everyStat(player),
      other: null,
      stories: storiesOf(player.id),
      notes: player.facts,
    }));
    return players.length ? [{ key: "all", name: "Players", first: false, players }] : [];
  }
  // A two-way player is in both sections: everything the first time, that section's own numbers the second.
  const seen = new Set<string>();
  const print = (placed: Placed, spot: number | null): PrintPlayer => {
    const { player, position, id } = placed;
    const numbers = playerNumbers(player, placed.kind, game.sport);
    const again = seen.has(player.id);
    seen.add(player.id);
    const rest = numbers.rest.filter((cell) => cell !== null);
    const brief: StatTable[] = rest.length
      ? [{ cols: rest.map((cell) => ({ label: cell.label, scoring: false })), rows: [{ name: "Season", cells: rest.map((cell) => cell.value) }] }]
      : [];
    return {
      id,
      player,
      position,
      spot,
      tables: again ? brief : numbers.tables,
      other: again ? null : (numbers.other ?? null),
      stories: again ? [] : storiesOf(player.id),
      notes: again ? [] : player.facts,
    };
  };
  return inOrder(startingSections(team.players, game.sport), game.orders[side])
    .filter((section) => section.players.length > 0)
    .map((section) => ({
      key: section.key,
      name: section.name,
      first: section.first,
      players: section.players.map((placed, i) => print(placed, section.ordered ? i + 1 : null)),
    }));
}

/** The partner sheet's two columns: each roster by number, and every pinned storyline of that side. */
export function partnerColumns(game: PrintGame): { team: LiveTeam; players: LivePlayer[]; stories: string[] }[] {
  return (["away", "home"] as const).map((side) => ({
    team: game[side],
    players: [...stillOn(game[side].players, game.orders[side])].sort(byNumber),
    stories: game.stories[side].map((story) => story.headline),
  }));
}
