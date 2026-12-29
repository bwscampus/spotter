import type { LivePlayer, LiveTeam } from "@/lib/live/board";
import { NO_TEAM_COLOR, teamColors } from "@/lib/live/board";
import { leaders } from "@/lib/live/prep/stats";
import type { LiveGame } from "@/lib/server/repo/live";
import { noteWords } from "@/lib/yourBoard/contents";
import { designGame, type DesignSport } from "./designTeams";

// =============================================================================
// A board with nobody on it yet (Jed, Dec 29: "no placeholder teams for custom
// boards. Include blank template things"): every box says what goes in it
// ("Away team", "Last name", PPG 00.0). It's the design teams' shape (how many
// players, at which positions, with which stats) with every name, number and
// word taken out, so the boxes are the size real ones are.
// =============================================================================

/** "PTS 19.4, 3P% 39.2" is "PTS 00.0, 3P% 00.0": the numbers go, a label's own digit stays. */
export const blankNumbers = (text: string): string => text.replace(/(?<![A-Za-z0-9])\d[\d.,-]*(?![\dA-Za-z])/g, (n) => n.replace(/\d/g, "0"));
const stats = <T extends { value: string }>(list: T[]): T[] => list.map((s) => ({ ...s, value: blankNumbers(s.value) }));

const NOTES = ["Player note", "Another note", "One more note"];

function blankPlayer(side: LiveTeam["side"], player: LivePlayer, i: number): LivePlayer {
  return {
    ...player,
    // The design's own id has the made-up name in it.
    id: `blank-${side}-${i}`,
    jersey: "00",
    first: "First",
    last: "Last name",
    grade: player.grade && "Yr.",
    height: player.height && "0-0",
    weight: player.weight && "000",
    respelling: null,
    facts: [],
    lead: stats(player.lead),
    more: stats(player.more),
    who: `blank|${side}${i}`,
    season: player.season?.map(blankNumbers),
    games: player.games?.map((game) => ({ ...game, opponent: "Opponent", line: blankNumbers(game.line) })),
    career: [],
    hometown: player.hometown && "Hometown",
    extra: player.extra && {
      tag: player.extra.tag && "Tag",
      notes: player.extra.notes.slice(0, NOTES.length).map((_, n) => NOTES[n]),
      lines: player.extra.lines.map((line) => ({ ...line, text: blankNumbers(line.text) })),
      from: null,
    },
  };
}

const CARD_LINE: Partial<Record<string, string>> = { coach: "Coach's name, years, record", last: "Final score, opponent", next: "Opponent, date" };

/** A board can show the next two games, so there are two. */
const twoToCome = (games: LiveTeam["results"]) => {
  const ahead = games.filter((game) => !game.result && !game.today);
  return ahead.length === 1 ? [...games, ahead[0]] : games;
};

function blankTeam(team: LiveTeam, sport: string): LiveTeam {
  return {
    ...team,
    id: `blank-${team.side}`,
    school: team.side === "away" ? "Away team" : "Home team",
    mascot: "",
    color: NO_TEAM_COLOR,
    ...teamColors(NO_TEAM_COLOR),
    record: "0-0",
    streak: null,
    numbers: stats(team.numbers),
    coach: "Coach's name",
    storylines: [],
    results: twoToCome(team.results).map((game) => ({ ...game, opponent: "Opponent", result: game.result && "0-0" })),
    // Nobody leads when everyone has zero, and a board with a Leaders box has to show it.
    leaders: leaders(team.players, sport).map(([name, best]) => [name, `Last name ${blankNumbers(best.split(" ").at(-1)!)}`]),
    players: team.players.map((player, i) => blankPlayer(team.side, player, i)),
    cards: team.cards?.map((card) => ({
      ...card,
      title: noteWords(card.title),
      lines: card.lines.length ? [CARD_LINE[card.kind] ?? "Team note"] : [],
      table: card.table && {
        ...card.table,
        rows: card.table.rows.map(([label, ...cells], i) => [card.kind === "quarters" ? (i === 0 ? "Team" : "Opponents") : label, ...cells.map(blankNumbers)]),
      },
    })),
  };
}

export type BoardGame = Pick<LiveGame, "id" | "away" | "home" | "rail">;

const games = new Map<string, BoardGame>();

/** A sport's blank game, made the first time a board needs it. */
export function blankGame(sport: string): BoardGame {
  let game = games.get(sport);
  if (!game) {
    const { away, home, rail } = designGame(sport as DesignSport, null);
    game = {
      id: `blank-${sport}`,
      away: blankTeam(away, sport),
      home: blankTeam(home, sport),
      rail: rail.map((story) => ({ ...story, playerId: null, headline: "Storyline headline", support: "The detail behind it" })),
    };
    games.set(sport, game);
  }
  return game;
}
