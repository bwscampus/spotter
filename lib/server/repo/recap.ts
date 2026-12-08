import type { ScoreChange } from "@/lib/recap/score";
import { missedRows, topSaid, type Counted } from "@/lib/recap/summary";
import { canTeach, heardForm, MAX_HEARD_AS, type TeachPlayer, type TeachRefusal } from "@/lib/recap/teach";
import type { DroppedTeam, RecapPlayer, RecapView } from "@/lib/recap/view";
import { spokenForms } from "@/lib/rosters/spokenForms";
import { isSpotMode } from "@/lib/rosters/types";
import { query, queryOne, type Queryable } from "../db";
import { isTeamId } from "./teams";

// =============================================================================
// The Post-Game Screen's reads and writes (SPEC; Jed, Dec 5; 0052). Owner
// first, like every repo here: another account's game or player is not found.
// The counts themselves are saved by End game (games.ts, endGame).
// =============================================================================

type GameRow = {
  id: string;
  neutral_site: boolean;
  starts_at: Date | null;
  game_date: string | null;
  home_score: number | null;
  away_score: number | null;
  recap_at: Date | null;
  cards_shown: number;
  recap_home_players: number | null;
  recap_away_players: number | null;
  home_roster_id: string | null;
  away_roster_id: string | null;
  home_school: string | null;
  away_school: string | null;
};

type TeamRow = { id: string; school: string; mascot: string | null };

type PlayerRow = {
  id: string;
  roster_id: string;
  jersey: string | null;
  first_name: string | null;
  last_name: string;
  pronunciations: string[];
  heard_as: string[];
  spot_mode: string;
  said: number | null;
  opened: number | null;
  tapped: number | null;
  held_back: number | null;
  closed_fast: number | null;
};

const GAME_COLUMNS = `g.id, g.neutral_site, g.starts_at, g.game_date::text as game_date, g.home_score, g.away_score, g.recap_at, g.cards_shown,
       g.recap_home_players, g.recap_away_players, g.home_roster_id, g.away_roster_id, g.home_school, g.away_school`;

/** One of the owner's ended games, not a booth partner's copy of it. */
async function endedGame(ownerId: string, gameId: string, client?: Queryable): Promise<GameRow | null> {
  if (!isTeamId(gameId)) return null;
  return queryOne<GameRow>(
    `select ${GAME_COLUMNS} from called_games g where g.owner_id = $1 and g.id = $2 and g.status = 'ended' and not g.booth_guest`,
    [ownerId, gameId],
    client,
  );
}

/** Both teams' players as they are now, each with the game's counts when it has any. */
async function gamePlayers(ownerId: string, game: GameRow, client?: Queryable): Promise<PlayerRow[]> {
  const teamIds = [game.home_roster_id, game.away_roster_id].filter((id): id is string => id !== null);
  if (teamIds.length === 0) return [];
  return query<PlayerRow>(
    `select p.id, p.roster_id, p.jersey, p.first_name, p.last_name, p.pronunciations, p.heard_as, p.spot_mode,
            c.said, c.opened, c.tapped, c.held_back, c.closed_fast
       from roster_players p
       left join game_recap_players c on c.owner_id = p.owner_id and c.player_id = p.id and c.game_id = $3
      where p.owner_id = $1 and p.roster_id = any($2::uuid[])
      order by p.sort_order, p.jersey nulls last, p.last_name`,
    [ownerId, teamIds, game.id],
    client,
  );
}

const teachPlayer = (row: PlayerRow): TeachPlayer => ({
  id: row.id,
  last: row.last_name,
  forms: spokenForms(row.last_name, row.pronunciations, row.heard_as),
  spotMode: isSpotMode(row.spot_mode) ? row.spot_mode : "normal",
  taught: row.heard_as.length,
});

export interface Recap {
  view: RecapView;
  /** Both teams' names as the matcher hears them, for the page's Teach check (lib/recap/teach.ts). */
  teach: { home: TeachPlayer[]; away: TeachPlayer[] };
  /** Every player with saved counts, in the page's team order: the players spreadsheet (lib/recap/csv.ts). */
  counted: Counted[];
}

/** The recap of one of the owner's ended games, or null. */
export async function getRecap(ownerId: string, gameId: string, client?: Queryable): Promise<Recap | null> {
  const game = await endedGame(ownerId, gameId, client);
  if (!game) return null;
  const teamIds = [game.home_roster_id, game.away_roster_id].filter((id): id is string => id !== null);
  const [teams, players] = await Promise.all([
    teamIds.length > 0 ? query<TeamRow>("select id, school, mascot from rosters where owner_id = $1 and id = any($2::uuid[])", [ownerId, teamIds], client) : [],
    gamePlayers(ownerId, game, client),
  ]);

  const side = (which: "home" | "away") => {
    const rosterId = which === "home" ? game.home_roster_id : game.away_roster_id;
    const team = teams.find((t) => t.id === rosterId) ?? null;
    const school = which === "home" ? game.home_school : game.away_school;
    const mine = team ? players.filter((p) => p.roster_id === team.id) : [];
    return {
      team,
      /** As Games names it: "Ashford Glen Falcons". */
      name: team ? [team.school, team.mascot].filter(Boolean).join(" ") : (school ?? (which === "home" ? "Home team" : "Away team")),
      /** As it's said in a booth: "Falcons". */
      short: team ? team.mascot || team.school : (school ?? (which === "home" ? "Home team" : "Away team")),
      score: which === "home" ? game.home_score : game.away_score,
      players: mine,
      savedWith: which === "home" ? game.recap_home_players : game.recap_away_players,
    };
  };
  const home = side("home");
  const away = side("away");
  // The page's order (lib/games.ts, matchup): away at home, or Team 1 (home) vs. Team 2.
  const [first, second] = game.neutral_site ? [home, away] : [away, home];

  const counted: Counted[] = [];
  for (const team of [first, second]) {
    for (const row of team.players) {
      if (row.said === null) continue;
      const player: RecapPlayer = {
        id: row.id,
        teamId: row.roster_id,
        team: team.short,
        jersey: row.jersey,
        first: row.first_name,
        last: row.last_name,
        pronunciation: row.pronunciations[0] ?? null,
      };
      counted.push({
        player,
        said: row.said,
        opened: row.opened ?? 0,
        tapped: row.tapped ?? 0,
        heldBack: row.held_back ?? 0,
        closedFast: row.closed_fast ?? 0,
      });
    }
  }

  const saved = game.recap_at !== null;
  const dropped: DroppedTeam[] = [];
  if (saved) {
    for (const team of [first, second]) {
      // Saved with names, and none are left: the team's players were replaced (an upload), or the team is gone.
      if ((team.savedWith ?? 0) > 0 && !team.players.some((row) => row.said !== null))
        dropped.push({ team: team.short, why: team.team ? "uploaded" : "deleted" });
    }
  }

  return {
    view: {
      gameId: game.id,
      startsAt: game.starts_at ? game.starts_at.toISOString() : null,
      gameDate: game.game_date,
      teams: [
        { name: first.name, score: first.score },
        { name: second.name, score: second.score },
      ],
      joiner: game.neutral_site ? "vs." : "at",
      saved,
      tiles: saved ? game.cards_shown : 0,
      said: topSaid(counted),
      missed: missedRows(counted),
      dropped,
    },
    teach: { home: home.players.map(teachPlayer), away: away.players.map(teachPlayer) },
    counted,
  };
}

/**
 * Saves or clears an ended game's final score. `change` is in the page's
 * order: away then home, or Team 1 then Team 2 at a neutral site. False when
 * the owner has no such ended game.
 */
export async function saveFinalScore(ownerId: string, gameId: string, change: ScoreChange, client?: Queryable): Promise<boolean> {
  if (!isTeamId(gameId)) return false;
  const rows = await query(
    `update called_games
        set home_score = case when neutral_site then $3::smallint else $4::smallint end,
            away_score = case when neutral_site then $4::smallint else $3::smallint end
      where owner_id = $1 and id = $2 and status = 'ended' and not booth_guest
      returning id`,
    [ownerId, gameId, change.first, change.second],
    client,
  );
  return rows.length > 0;
}

export type TeachResult = { ok: true } | { ok: false; why: TeachRefusal | "not_found" };

/**
 * "Teach it" (Jed, Dec 5): saves a spelling the mic wrote as one more way to
 * hear a player of one of the game's two teams, for every later game. Checked
 * again here with the game's rosters as they are now (lib/recap/teach.ts), so
 * a spelling that sounds like another player is never saved, whatever the
 * page sent.
 */
export async function teachHeardAs(ownerId: string, gameId: string, playerId: string, heard: string, client?: Queryable): Promise<TeachResult> {
  if (!isTeamId(playerId)) return { ok: false, why: "not_found" };
  const game = await endedGame(ownerId, gameId, client);
  if (!game) return { ok: false, why: "not_found" };
  const players = await gamePlayers(ownerId, game, client);
  const of = (rosterId: string | null) => players.filter((p) => p.roster_id === rosterId).map(teachPlayer);
  const why = canTeach(heard, playerId, of(game.home_roster_id), of(game.away_roster_id));
  if (why) return { ok: false, why };
  const rows = await query(
    `update roster_players
        set heard_as = array_append(heard_as, $3::text)
      where owner_id = $1 and id = $2 and cardinality(heard_as) < $4 and not ($3::text = any(heard_as))
      returning id`,
    [ownerId, playerId, heardForm(heard), MAX_HEARD_AS],
    client,
  );
  return rows.length > 0 ? { ok: true } : { ok: false, why: "full" };
}
