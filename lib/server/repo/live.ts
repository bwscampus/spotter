import { liveTeam, type LiveTeam, type PlayerSource, type TeamSource } from "@/lib/live/board";
import { isLayoutKey, isMine, savedLayout, type LayoutKey } from "@/lib/live/layouts";
import { cleanBoards, type SavedBoard } from "@/lib/live/template";
import type { VoicePlayer } from "@/lib/live/voice";
import { spokenForms } from "@/lib/rosters/spokenForms";
import { isSpotMode } from "@/lib/rosters/types";
import { query, queryOne, type Queryable } from "../db";
import { schedulesFor } from "./schedule";
import { cleanSetup } from "@/lib/storylines/clean";
import { computeStorylines } from "@/lib/storylines/compute";
import type { LiveStory } from "@/lib/storylines/types";
import { isTimeZone, localDate } from "@/lib/scheduleGame";
import { liveStories, STORY_PLAYER_COLUMNS, STORY_TEAM_COLUMNS, storyTeam, withPlayers, type StoryPlayerRow, type StoryTeamRow } from "./storylines";
import { isTeamId } from "./teams";

// =============================================================================
// The live screen's reads and its one setting (Phase 5, Jed, Dec 3). Owner
// first: another account's game is not found.
// =============================================================================

export interface LiveGame {
  id: string;
  sport: string;
  neutral: boolean;
  /** The game's date, "2026-12-11". */
  date: string | null;
  away: LiveTeam;
  home: LiveTeam;
  /** The board this sport opens with, or null: the picker asks first. */
  layout: LayoutKey | null;
  /** The reader's own boards for this sport (Jed, Dec 7), drawn by their own layout keys. */
  boards: SavedBoard[];
  /**
   * What the voice step listens for, all here before the mic turns on (TECH_RULES
   * rule 1): each team's names as the matcher reads them, and the game's name
   * picks (Create Game's "Same or similar names", or two × presses live).
   */
  voice: { home: VoicePlayer[]; away: VoicePlayer[]; picks: string[] };
  /** Each side's pinned storylines for the left column, in the announcer's order (Phase 5, Jed, Dec 4). */
  stories: Record<"home" | "away", LiveStory[]>;
}

export type LiveGameRow = {
  id: string;
  status: string;
  sport: string | null;
  neutral_site: boolean;
  game_date: string | null;
  home_roster_id: string | null;
  away_roster_id: string | null;
  board_layouts: unknown;
  /** The reader's own boards, as saved (0057). */
  boards: unknown;
  name_picks: string[];
  storyline_setup: unknown;
  time_zone: string | null;
};

type VoiceColumns = { spoken_forms: string[]; heard_as: string[]; spot_mode: string };

/**
 * One of the owner's live games with everything its board shows: both teams,
 * their players and schedules, and the board this sport opens with. "ended"
 * when the game is over, null when the owner has no such live game (or a team
 * was deleted after it started).
 */
export async function getLiveGame(ownerId: string, gameId: string, client?: Queryable): Promise<LiveGame | "ended" | null> {
  if (!isTeamId(gameId)) return null;
  const game = await queryOne<LiveGameRow>(
    `select ${LIVE_GAME_COLUMNS}
       from called_games g join users u on u.id = g.owner_id
      where g.owner_id = $1 and g.id = $2 and not g.booth_guest`,
    [ownerId, gameId],
    client,
  );
  if (!game) return null;
  if (game.status === "ended") return "ended";
  if (game.status !== "live") return null;
  return liveBoard(ownerId, game, client);
}

/**
 * A scheduled game's test board (Jed, Dec 6): the board it will have, with
 * nothing started. `gameDay` is true on its day where it was scheduled (the
 * same check Start game makes), when the test board offers Start game.
 * "live" and "ended" send the page on to the live board or the recap;
 * "team_gone" when one of its teams was deleted; null when the owner has no
 * such game.
 */
export async function getTestBoard(
  ownerId: string,
  gameId: string,
  now = new Date(),
  client?: Queryable,
): Promise<{ game: LiveGame; gameDay: boolean } | "live" | "ended" | "team_gone" | null> {
  if (!isTeamId(gameId)) return null;
  const game = await queryOne<LiveGameRow>(
    `select ${LIVE_GAME_COLUMNS}
       from called_games g join users u on u.id = g.owner_id
      where g.owner_id = $1 and g.id = $2 and not g.booth_guest`,
    [ownerId, gameId],
    client,
  );
  if (!game) return null;
  if (game.status === "ended") return "ended";
  if (game.status === "live") return "live";
  const board = await liveBoard(ownerId, game, client);
  // A team was deleted: Games still lists the game, so the page says why (Start game's own words).
  if (!board) return "team_gone";
  const today = localDate(now, game.time_zone && isTimeZone(game.time_zone) ? game.time_zone : "UTC");
  return { game: board, gameDay: !game.game_date || game.game_date <= today };
}

/** The columns liveBoard reads from called_games (g) and the reader's own users row (u). */
export const LIVE_GAME_COLUMNS = `g.id, g.status, g.sport, g.neutral_site, g.game_date::text as game_date, g.home_roster_id, g.away_roster_id, u.board_layouts, g.name_picks,
            (select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'spec', t.spec) order by t.created_at) from board_templates t where t.owner_id = u.id) as boards,
            g.storyline_setup, g.time_zone`;

/**
 * Everything a board shows for one game row: its two teams (owned by
 * `rosterOwner`), their players, schedules and storylines, the game's name
 * picks, and the board the reader opens this sport with. Null when a team is
 * gone. A booth partner's board reads the host's game through it
 * (lib/server/repo/booth.ts), with the partner's own board choice.
 */
export async function liveBoard(rosterOwner: string, game: LiveGameRow, client?: Queryable): Promise<LiveGame | null> {
  const ownerId = rosterOwner;
  if (!game.home_roster_id || !game.away_roster_id) return null;
  const teamIds = [game.home_roster_id, game.away_roster_id];
  const [teams, players, schedules] = await Promise.all([
    query<TeamSource & StoryTeamRow>(
      `select id, school, mascot, primary_color as color, coach, storylines, sport, ${STORY_TEAM_COLUMNS} from rosters where owner_id = $1 and id = any($2::uuid[])`,
      [ownerId, teamIds],
      client,
    ),
    query<PlayerSource & VoiceColumns & StoryPlayerRow>(
      `select id, roster_id, jersey, first_name, last_name, position, grade, height, weight, pronunciations, starter, facts, season_lines,
              spoken_forms, heard_as, spot_mode, ${STORY_PLAYER_COLUMNS}
         from roster_players where owner_id = $1 and roster_id = any($2::uuid[])
        order by sort_order, jersey nulls last, last_name`,
      [ownerId, teamIds],
      client,
    ),
    schedulesFor(ownerId, teamIds, client),
  ]);
  const home = teams.find((t) => t.id === game.home_roster_id);
  const away = teams.find((t) => t.id === game.away_roster_id);
  if (!home || !away) return null;
  const sport = game.sport ?? home.sport;
  // A board of yours counts only for the sport it was learned from.
  const boards = cleanBoards(game.boards).filter((board) => board.template.sport === sport);
  const build = (side: "home" | "away", team: TeamSource) =>
    liveTeam(
      side,
      team,
      players.filter((p) => p.roster_id === team.id),
      schedules.get(team.id) ?? [],
      sport,
      game.game_date,
    );
  // Built again here rather than read back, as the old game build did, so a
  // change to how forms are made reaches every saved roster without a re-save.
  const voiceOf = (team: TeamSource): VoicePlayer[] =>
    players
      .filter((p) => p.roster_id === team.id)
      .map((p) => ({
        rosterId: p.id,
        jersey: p.jersey,
        first_name: p.first_name,
        last_name: p.last_name,
        spoken_forms: spokenForms(p.last_name, p.pronunciations, p.heard_as),
        spot_mode: isSpotMode(p.spot_mode) ? p.spot_mode : "normal",
      }));
  // The storylines as Create Game showed them, with the announcer's choices; worked out again, so a new upload reaches them.
  const homeStory = storyTeam("home", home, players, schedules.get(home.id) ?? []);
  const awayStory = storyTeam("away", away, players, schedules.get(away.id) ?? []);
  const rows = computeStorylines({
    sport,
    home: homeStory,
    away: awayStory,
    date: game.game_date ?? localDate(new Date(), "UTC"),
    timeZone: game.time_zone,
  });
  const setup = withPlayers(cleanSetup(game.storyline_setup)?.setup ?? null, [homeStory, awayStory]);
  return {
    id: game.id,
    sport,
    neutral: game.neutral_site,
    date: game.game_date,
    away: build("away", away),
    home: build("home", home),
    layout: savedLayout(game.board_layouts, sport, boards),
    boards,
    voice: { home: voiceOf(home), away: voiceOf(away), picks: game.name_picks },
    stories: liveStories(rows, setup),
  };
}

/** The most players one shared name can hold. More than this is not a pick, it's a mistake. */
const MAX_NAME_GROUP = 10;

/**
 * A pick made during a live game (Jed, Dec 3: two × presses on the same player
 * mean "don't open this one"): `keep` opens on the shared name alone from now
 * on, and the rest of `group` don't. Replaces any earlier pick in the group.
 * Only the owner's live game, and only players on its two teams. False
 * otherwise.
 */
export async function saveNamePick(ownerId: string, gameId: string, keep: readonly string[], group: readonly string[], client?: Queryable): Promise<boolean> {
  if (!isTeamId(gameId)) return false;
  if (keep.length === 0 || group.length > MAX_NAME_GROUP || ![...keep, ...group].every(isTeamId)) return false;
  if (!keep.every((id) => group.includes(id))) return false;
  const row = await queryOne<{ id: string }>(
    `update called_games g set name_picks = array(
        select distinct x from unnest(
          array(select unnest(g.name_picks) except select unnest($4::uuid[]))
          || array(select p.id from roster_players p
                    where p.owner_id = $1 and p.roster_id in (g.home_roster_id, g.away_roster_id) and p.id = any($3::uuid[]))
        ) x)
      where g.owner_id = $1 and g.id = $2 and g.status = 'live' and not g.booth_guest
        and exists (select 1 from roster_players p
                     where p.owner_id = $1 and p.roster_id in (g.home_roster_id, g.away_roster_id) and p.id = any($3::uuid[]))
      returning g.id`,
    [ownerId, gameId, keep, group],
    client,
  );
  return row !== null;
}

/** Remembers the board a sport opens with (the one used last). False when the key isn't one of the sport's boards. */
export async function saveBoardLayout(userId: string, sport: string, key: string, client?: Queryable): Promise<boolean> {
  // One of your own is checked in the statement: only a board you have for this sport.
  if (!isMine(key) && !isLayoutKey(sport, key)) return false;
  const rows = await query(
    `update users set board_layouts = board_layouts || jsonb_build_object($2::text, lower($3::text))
      where id = $1 and ($3 not like 'mine:%' or exists (select 1 from board_templates t where t.owner_id = $1 and t.sport = $2 and 'mine:' || t.id = lower($3)))
      returning id`,
    [userId, sport, key],
    client,
  );
  return rows.length > 0;
}

/** The matchup of one of the owner's games, for the post-game page, or null. */
export async function getGameMatchup(
  ownerId: string,
  gameId: string,
  client?: Queryable,
): Promise<{ home: string; away: string; neutral: boolean; status: string } | null> {
  if (!isTeamId(gameId)) return null;
  return queryOne(
    `select coalesce((select concat_ws(' ', r.school, r.mascot) from rosters r where r.id = g.home_roster_id and r.owner_id = g.owner_id), g.home_school, 'Home team') as home,
            coalesce((select concat_ws(' ', r.school, r.mascot) from rosters r where r.id = g.away_roster_id and r.owner_id = g.owner_id), g.away_school, 'Away team') as away,
            g.neutral_site as neutral, g.status
       from called_games g where g.owner_id = $1 and g.id = $2 and not g.booth_guest`,
    [ownerId, gameId],
    client,
  );
}
