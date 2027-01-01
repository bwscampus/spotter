import { liveTeam, type LiveTeam, type PlayerSource, type ScheduleSource, type TeamSource } from "@/lib/live/board";
import type { LiveStory, RailStory } from "@/lib/storylines/types";
import practice from "./basketball.json";

// =============================================================================
// The practice game (lib/practice/basketball.json: Kettle Creek at Ashford
// Glen) as the live board draws it, built in the browser with the same
// liveTeam() a real game uses (lib/live/board.ts), so the landing page shows
// the real board with made-up teams (Jed, Dec 3). No database: the JSON has no
// ids, coach or storylines, so they're made here. Every name is invented.
// =============================================================================

type PracticeTeam = (typeof practice.teams)[number];

/** Made-up coaches and storylines. */
const EXTRAS: Record<string, { coach: string; storylines: string[] }> = {
  falcons: {
    coach: "Dana Whitfield",
    storylines: [
      "Pruitt has 15 or more in every game",
      "Nine straight home wins dating to last season",
      "Przybylski has 3 double-doubles in 4 games",
      "Blankenship has 9 blocks in 4 games",
      "Pruitt scored 27 in the opener",
      "Nwachukwu transferred in from Millbrook Academy",
      "Thao hit 3 of 4 threes vs. Stonegate",
      "Carter's dad coached the JV here",
      "The only loss was by two points",
      "Both home wins were by 13 or more",
    ],
  },
  comets: {
    coach: "Marcus Oyelaran",
    storylines: [
      "Hargrove leads the league at 22 a game",
      "Tuipulotu has four straight double-doubles",
      "Hargrove hit the game-winner vs. Tolland Ridge",
      "Nguyen has 22 assists in four games",
      "Carter took 9 charges in four games",
      "Radovanovic moved from Belgrade in 8th grade",
      "Tuipulotu also starts at tight end",
      "The only loss was by three points",
      "Beat Seaview by 23 on the road",
      "Two of four games decided by three",
    ],
  },
};

/** A player's id on the practice board: the team's key and the jersey ("falcons-00"). */
export const practicePlayerId = (teamKey: string, jersey: string) => `${teamKey}-${jersey}`;

function build(side: "home" | "away", team: PracticeTeam): LiveTeam {
  const source: TeamSource = {
    id: team.key,
    school: team.roster.school,
    mascot: team.roster.mascot,
    color: team.roster.primary_color,
    coach: EXTRAS[team.key]?.coach ?? null,
    storylines: EXTRAS[team.key]?.storylines ?? [],
  };
  const players: PlayerSource[] = team.players.map((p) => ({
    id: practicePlayerId(team.key, p.jersey),
    jersey: p.jersey,
    first_name: p.first_name,
    last_name: p.last_name,
    position: p.position,
    grade: p.grade,
    height: p.height,
    weight: p.weight,
    pronunciations: p.pronunciations,
    starter: p.starter,
    facts: p.facts,
    season_lines: p.season_lines,
    game_lines: "game_lines" in p ? (p.game_lines as PlayerSource["game_lines"]) : [],
  }));
  const schedule: ScheduleSource[] = team.schedule.map((g) => ({
    game_date: g.game_date,
    opponent: g.opponent,
    site: g.site as ScheduleSource["site"],
    team_score: g.team_score,
    opponent_score: g.opponent_score,
    is_league: g.is_league,
  }));
  return liveTeam(side, source, players, schedule, "basketball", practice.matchup.game_date);
}

const teamByKey = (key: string) => {
  const team = practice.teams.find((t) => t.key === key);
  if (!team) throw new Error(`No practice team "${key}"`);
  return team;
};

/** Both practice teams, ready for any basketball board: Kettle Creek (away) at Ashford Glen (home). */
export const PRACTICE_BOARD: { away: LiveTeam; home: LiveTeam } = {
  away: build("away", teamByKey(practice.matchup.away)),
  home: build("home", teamByKey(practice.matchup.home)),
};

/**
 * The storyline boards of the practice game (Phase 5): each team's
 * made-up ones, about the player whose surname they name, so his storyline
 * lights while his tile is open, as on a real game's board.
 */
export const PRACTICE_STORIES: Record<"home" | "away", LiveStory[]> = {
  away: stories(PRACTICE_BOARD.away),
  home: stories(PRACTICE_BOARD.home),
};
/** Both teams' together, as the live screen gets them. */
export const PRACTICE_RAIL: RailStory[] = (["away", "home"] as const).flatMap((side) => PRACTICE_STORIES[side].map((story) => ({ ...story, side })));

function stories(team: LiveTeam): LiveStory[] {
  return team.storylines.map((headline, i) => {
    const named = team.players.filter((player) => new RegExp(`\\b${player.last}\\b`).test(headline));
    return { key: `${team.side}:${i}`, headline, playerId: named.length === 1 ? named[0].id : null };
  });
}

/** One name said on air: the player whose tile opens, the line the mic heard, and the words in it that named him. */
export type PracticeCall = { playerId: string; heard: string; name: string };

/**
 * Lines from the practice call (docs/practice-script.md), in the order a
 * landing-page board plays them, alternating teams. `name` is the part of
 * `heard` the bar marks.
 */
export const PRACTICE_CALLS: readonly PracticeCall[] = [
  { playerId: "comets-3", heard: "Jab step, rises up. Three, Hargrove! The Comets strike first", name: "Hargrove" },
  { playerId: "falcons-00", heard: "Outlet to double zero, Nwachukwu, ahead to Przybylski trailing", name: "Nwachukwu" },
  { playerId: "comets-13", heard: "Tuipulotu posts up on Przybylski, spins baseline. Bucket, Tuipulotu!", name: "Tuipulotu" },
  { playerId: "falcons-0", heard: "Number zero, Pruitt, with it at the top. Clears it out, step back.", name: "Pruitt" },
  { playerId: "comets-32", heard: "Echeverria brings it across, finds Szczepanski on the block.", name: "Szczepanski" },
  { playerId: "falcons-5", heard: "Goes up, and it's in, and the whistle! And one, Przybylski!", name: "Przybylski" },
  { playerId: "comets-34", heard: "And in the middle, six foot eight, number thirty-four, Luka Radovanovic.", name: "Radovanovic" },
  { playerId: "falcons-12", heard: "Kowalczyk to Thao in the corner. Three, Thao! Vang Thao off the bench", name: "Thao" },
];
