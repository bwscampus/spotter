import type { Activity, Entry } from "@/lib/activity";
import type { GameRow } from "@/lib/games";
import { query, queryOne, type Queryable } from "../db";
import { listGames } from "./games";

// =============================================================================
// Home (SPEC, Home Screen; Jed, Dec 2): the account's name, its next scheduled
// games, the first-game checklist, and the times its activity happened. Owner
// first, like the other repos. Counts and times only, never a player's name
// (TECH_RULES 4). A booth partner's own copy of a game isn't the account's game.
// =============================================================================

export interface HomeChecklist {
  roster: boolean;
  game: boolean;
  micCheck: boolean;
  invite: boolean;
}

export interface HomeData {
  name: string | null;
  /** Scheduled games that haven't started yet, soonest first. */
  upcoming: GameRow[];
  /** Null once a game has been called (SPEC: "only until the first game is called"). */
  checklist: HomeChecklist | null;
  activity: Activity;
}

type Flags = { name: string | null; roster: boolean; game: boolean; invite: boolean; called: boolean };

export async function homeData(ownerId: string, now: number, client?: Queryable): Promise<HomeData> {
  const flags = await queryOne<Flags>(
    `select u.name,
            (u.first_roster_at is not null or exists (select 1 from rosters r where r.owner_id = u.id)) as roster,
            exists (select 1 from called_games g where g.owner_id = u.id and not g.booth_guest) as game,
            exists (select 1 from booth_invites i where i.owner_id = u.id) as invite,
            exists (select 1 from called_games g where g.owner_id = u.id and not g.booth_guest and g.status = 'ended') as called
       from users u where u.id = $1`,
    [ownerId],
    client,
  );
  const [games, created, called, teams] = await Promise.all([
    listGames(ownerId, client),
    query<{ at: Date }>("select created_at as at from called_games where owner_id = $1 and not booth_guest", [ownerId], client),
    query<{ at: Date; tiles: number }>(
      "select ended_at as at, cards_shown as tiles from called_games where owner_id = $1 and not booth_guest and status = 'ended' and ended_at is not null",
      [ownerId],
      client,
    ),
    query<{ at: Date }>("select created_at as at from rosters where owner_id = $1", [ownerId], client),
  ]);

  const upcoming = games
    .filter((game) => game.kind === "scheduled" && game.startsAt !== null && Date.parse(game.startsAt) >= now)
    .sort((a, b) => Date.parse(a.startsAt!) - Date.parse(b.startsAt!));
  const entries = (rows: { at: Date }[]): Entry[] => rows.map((row) => ({ at: row.at.toISOString() }));

  return {
    name: flags?.name ?? null,
    upcoming,
    // The mic check isn't built yet, so nothing can tick it (Jed, Dec 2: only tick what the user really did).
    checklist: flags && !flags.called ? { roster: flags.roster, game: flags.game, micCheck: false, invite: flags.invite } : null,
    activity: {
      gamesCreated: entries(created),
      gamesCalled: entries(called),
      tilesShown: called.filter((row) => row.tiles > 0).map((row) => ({ at: row.at.toISOString(), count: row.tiles })),
      teamsCreated: entries(teams),
    },
  };
}
