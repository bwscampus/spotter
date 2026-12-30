import type { Activity, Entry } from "@/lib/activity";
import { homeGames, type GameRow } from "@/lib/games";
import { query, queryOne, type Queryable } from "../db";
import { listGames } from "./games";

// =============================================================================
// Home (SPEC, Home Screen; Jed, Dec 2): the account's name, its next scheduled
// games, and the first-game checklist. The times its activity happened are for
// the profile's Analytics (Jed, Dec 30: not on Home too). Owner first, like
// the other repos. Counts and times only, never a player's name
// (TECH_RULES 4). A booth partner's own copy of a game isn't the account's game.
// =============================================================================

export interface HomeChecklist {
  roster: boolean;
  game: boolean;
  invite: boolean;
}

export interface HomeData {
  name: string | null;
  /** Games started and not ended, newest first (Jed, Dec 30). */
  live: GameRow[];
  /** Scheduled games to come, and one whose start time has just gone by, soonest first. */
  upcoming: GameRow[];
  /** Null once a game has been called (SPEC: "only until the first game is called"). */
  checklist: HomeChecklist | null;
}

type Flags = { name: string | null; roster: boolean; game: boolean; invite: boolean; called: boolean };

export async function homeData(ownerId: string, now: number, client?: Queryable): Promise<HomeData> {
  const [flags, games] = await Promise.all([
    queryOne<Flags>(
      `select u.name,
            exists (select 1 from rosters r where r.owner_id = u.id) as roster,
            exists (select 1 from called_games g where g.owner_id = u.id and not g.booth_guest) as game,
            exists (select 1 from booth_invites i where i.owner_id = u.id and i.shared_at is not null)
              or exists (select 1 from booth_members m where m.host_id = u.id) as invite,
            exists (select 1 from called_games g where g.owner_id = u.id and not g.booth_guest and g.status = 'ended') as called
       from users u where u.id = $1`,
      [ownerId],
      client,
    ),
    listGames(ownerId, client),
  ]);
  const { live, next } = homeGames(games, now);
  return {
    name: flags?.name ?? null,
    live,
    upcoming: next,
    checklist: flags && !flags.called ? { roster: flags.roster, game: flags.game, invite: flags.invite } : null,
  };
}

/** When the account made and called its games and teams, for the profile's Analytics (SPEC, Usage Analytics). */
export async function activityData(ownerId: string, client?: Queryable): Promise<Activity> {
  const [created, called, teams] = await Promise.all([
    query<{ at: Date }>("select created_at as at from called_games where owner_id = $1 and not booth_guest", [ownerId], client),
    query<{ at: Date; tiles: number }>(
      "select ended_at as at, cards_shown as tiles from called_games where owner_id = $1 and not booth_guest and status = 'ended' and ended_at is not null",
      [ownerId],
      client,
    ),
    query<{ at: Date }>("select created_at as at from rosters where owner_id = $1", [ownerId], client),
  ]);
  const entries = (rows: { at: Date }[]): Entry[] => rows.map((row) => ({ at: row.at.toISOString() }));
  return {
    gamesCreated: entries(created),
    gamesCalled: entries(called),
    tilesShown: called.filter((row) => row.tiles > 0).map((row) => ({ at: row.at.toISOString(), count: row.tiles })),
    teamsCreated: entries(teams),
  };
}
