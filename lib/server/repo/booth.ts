import { nameOr } from "@/lib/booth/wire";
import { linkToken, tokenHash } from "@/lib/server/booth/link";
import { query, queryOne, type Queryable } from "../db";
import { LIVE_GAME_COLUMNS, liveBoard, type LiveGame, type LiveGameRow } from "./live";
import { isTeamId } from "./teams";

// =============================================================================
// The booth-partner invite (SPEC, Booth Partner Invite; Jed, Dec 6; 0031 and
// 0054). Every function takes the signed-in account's id first and answers
// only for it: the host's side reads the host's own game, the partner's side
// reads through an active membership.
//
// TECH_RULES rule 7's one exception lives here and nowhere else: a partner
// reads the host's two teams, pinned storylines and name picks for that one
// game, only while an active partner, until the game ends. Read-only.
// =============================================================================

/** Up to two partners (0031). */
export const SEATS = 2;
/** "Email it" sends at most this many invites an hour per account. */
export const INVITE_EMAILS_PER_HOUR = 10;

const HOST_FALLBACK = "Your booth partner";
const PARTNER_FALLBACK = "Your partner";

/** The two teams as the game names them: school and mascot, or the school saved when it started. */
const teamSql = (side: "home" | "away") => `
  coalesce(
    (select concat_ws(' ', r.school, r.mascot) from rosters r where r.id = g.${side}_roster_id and r.owner_id = g.owner_id),
    g.${side}_school,
    '${side === "home" ? "Home team" : "Away team"}'
  )`;
const schoolSql = (side: "home" | "away") => `
  coalesce((select r.school from rosters r where r.id = g.${side}_roster_id and r.owner_id = g.owner_id), g.${side}_school, '${side === "home" ? "Home team" : "Away team"}')`;

export interface BoothGame {
  id: string;
  status: "draft" | "live" | "ended";
  /** "Kettle Creek Comets", "Ashford Glen Falcons". */
  home: string;
  away: string;
  /** "Kettle Creek", "Ashford Glen": what the email names. */
  homeSchool: string;
  awaySchool: string;
  neutral: boolean;
  startsAt: Date | null;
  timeZone: string | null;
  gameDate: string | null;
  /** The host's profile name, or "Your booth partner". */
  host: string;
}

type GameRow = {
  id: string;
  status: BoothGame["status"];
  home: string;
  away: string;
  home_school: string;
  away_school: string;
  neutral_site: boolean;
  starts_at: Date | null;
  time_zone: string | null;
  game_date: string | null;
  host: string | null;
};

/** The game's status as the booth sees it: a scheduled game nobody started is over 12 hours after its start (0054, booth_passed). */
const STATUS_SQL = "case when public.booth_passed(g.status, g.starts_at) then 'ended' else g.status end";

const GAME_COLUMNS = `g.id, ${STATUS_SQL} as status, ${teamSql("home")} as home, ${teamSql("away")} as away,
  ${schoolSql("home")} as home_school, ${schoolSql("away")} as away_school,
  g.neutral_site, g.starts_at, g.time_zone, g.game_date::text as game_date,
  (select u.name from users u where u.id = g.owner_id) as host`;

const toGame = (row: GameRow): BoothGame => ({
  id: row.id,
  status: row.status,
  home: row.home,
  away: row.away,
  homeSchool: row.home_school,
  awaySchool: row.away_school,
  neutral: row.neutral_site,
  startsAt: row.starts_at,
  timeZone: row.time_zone,
  gameDate: row.game_date,
  host: nameOr(row.host, HOST_FALLBACK),
});

// -----------------------------------------------------------------------------
// The host's side: the Invite page.
// -----------------------------------------------------------------------------

export interface Partner {
  id: string;
  name: string;
  joinedAt: Date;
}

export interface Invite {
  game: BoothGame;
  /** The link's token, or null once the game is over. */
  token: string | null;
  partners: Partner[];
}

async function partnersOf(gameId: string, client?: Queryable): Promise<Partner[]> {
  const rows = await query<{ id: string; name: string | null; joined_at: Date }>(
    `select m.guest_id as id, u.name, m.joined_at
       from booth_members m join users u on u.id = m.guest_id
      where m.host_game_id = $1 and m.state = 'active'
      order by m.joined_at`,
    [gameId],
    client,
  );
  return rows.map((row) => ({ id: row.id, name: nameOr(row.name, PARTNER_FALLBACK), joinedAt: row.joined_at }));
}

/**
 * The Invite page for one of the owner's games, making its link the first
 * time. Null when the owner has no such game (or it's a draft never
 * scheduled). Once the game is over the link is gone (token null).
 */
export async function getInvite(ownerId: string, gameId: string, client?: Queryable): Promise<Invite | null> {
  if (!isTeamId(gameId)) return null;
  const row = await queryOne<GameRow>(
    `select ${GAME_COLUMNS} from called_games g
      where g.owner_id = $1 and g.id = $2 and not g.booth_guest
        and (g.status <> 'draft' or g.starts_at is not null)`,
    [ownerId, gameId],
    client,
  );
  if (!row) return null;
  const game = toGame(row);
  if (game.status === "ended") return { game, token: null, partners: await partnersOf(gameId, client) };
  // The link at version 1, made once; a second laptop opening the page at the same moment changes nothing.
  await query(
    `insert into booth_invites (game_id, owner_id, token_hash, link_version) values ($1, $2, $3, 1)
     on conflict (game_id) do nothing`,
    [gameId, ownerId, tokenHash(linkToken(gameId, 1))],
    client,
  );
  const invite = await queryOne<{ link_version: number }>(
    "select link_version from booth_invites where game_id = $1 and owner_id = $2",
    [gameId, ownerId],
    client,
  );
  if (!invite) return null;
  return { game, token: linkToken(gameId, invite.link_version), partners: await partnersOf(gameId, client) };
}

/** "Make a new link": the old one stops working. The new token, or null when the game isn't the owner's or is over. */
export async function newLink(ownerId: string, gameId: string, client?: Queryable): Promise<string | null> {
  if (!isTeamId(gameId)) return null;
  const current = await queryOne<{ link_version: number }>(
    `select i.link_version from booth_invites i join called_games g on g.id = i.game_id and g.owner_id = i.owner_id
      where i.owner_id = $1 and i.game_id = $2 and g.status in ('draft', 'live') and not public.booth_passed(g.status, g.starts_at)`,
    [ownerId, gameId],
    client,
  );
  if (!current) return null;
  const next = current.link_version + 1;
  // Only from the version read: two presses at once make one new link, not two.
  const moved = await queryOne<{ link_version: number }>(
    `update booth_invites set link_version = $3, token_hash = $4
      where owner_id = $1 and game_id = $2 and link_version = $5 returning link_version`,
    [ownerId, gameId, next, tokenHash(linkToken(gameId, next)), current.link_version],
    client,
  );
  const version =
    moved?.link_version ??
    (await queryOne<{ link_version: number }>("select link_version from booth_invites where owner_id = $1 and game_id = $2", [ownerId, gameId], client))
      ?.link_version;
  return version ? linkToken(gameId, version) : null;
}

/** The host copied or emailed the link: Home's "Invite a booth partner" is done. The first time only. */
export async function markShared(ownerId: string, gameId: string, client?: Queryable): Promise<void> {
  if (!isTeamId(gameId)) return;
  await query("update booth_invites set shared_at = now() where owner_id = $1 and game_id = $2 and shared_at is null", [ownerId, gameId], client);
}

/** The host's Remove. The partner's name when they were in the game, else null. */
export async function removePartner(ownerId: string, gameId: string, guestId: string, client?: Queryable): Promise<string | null> {
  if (!isTeamId(gameId) || !isTeamId(guestId)) return null;
  const row = await queryOne<{ removed: boolean; name: string | null }>(
    "select public.booth_remove($1, $2, $3) as removed, (select name from users where id = $3) as name",
    [ownerId, gameId, guestId],
    client,
  );
  return row?.removed ? nameOr(row.name, PARTNER_FALLBACK) : null;
}

/**
 * Counts one "Email it" against the hourly limit, for one of the owner's
 * games that's still on. "sent" when it may go, "limit" past 10 an hour,
 * null when the game isn't the owner's or is over. Counts only: never the address.
 */
export async function countInviteEmail(ownerId: string, gameId: string, client?: Queryable): Promise<"sent" | "limit" | null> {
  if (!isTeamId(gameId)) return null;
  const game = await queryOne(
    "select 1 from called_games g where g.owner_id = $1 and g.id = $2 and not g.booth_guest and g.status in ('draft', 'live') and not public.booth_passed(g.status, g.starts_at)",
    [ownerId, gameId],
    client,
  );
  if (!game) return null;
  const counted = await queryOne(
    `insert into booth_invite_emails (owner_id)
     select $1 where (select count(*) from booth_invite_emails where owner_id = $1 and sent_at > now() - interval '1 hour') < $2
     returning owner_id`,
    [ownerId, INVITE_EMAILS_PER_HOUR],
    client,
  );
  return counted ? "sent" : "limit";
}

// -----------------------------------------------------------------------------
// The partner's side: the Join page and the partner's board.
// -----------------------------------------------------------------------------

/** What the Join page says about a link. "bad" when it matches no game. */
export type Found = { state: "open" | "full" | "ended" | "removed" | "unready" | "own" | "joined"; game: BoothGame } | { state: "bad"; game: null };

/** The game a link opens, as `viewer` (null when signed out) would see it. */
export async function findInvite(viewer: string | null, token: string, client?: Queryable): Promise<Found> {
  const row = await queryOne<GameRow & { owner_id: string; teams: boolean; taken: number; mine: string | null }>(
    `select ${GAME_COLUMNS}, g.owner_id, (g.home_roster_id is not null and g.away_roster_id is not null) as teams,
            (select count(*)::int from booth_members m where m.host_game_id = g.id and m.state = 'active') as taken,
            (select m.state from booth_members m where m.host_game_id = g.id and m.guest_id = $2) as mine
       from booth_invites i join called_games g on g.id = i.game_id and g.owner_id = i.owner_id
      where i.token_hash = $1 and not g.booth_guest`,
    [tokenHash(token), viewer],
    client,
  );
  if (!row) return { state: "bad", game: null };
  const game = toGame(row);
  if (game.status === "ended") return { state: "ended", game };
  if (viewer && row.owner_id === viewer) return { state: "own", game };
  if (row.mine === "removed") return { state: "removed", game };
  // Its host deleted one of the teams, so there's no board to open yet.
  if (!row.teams) return { state: "unready", game };
  if (row.mine === "active") return { state: "joined", game };
  if (row.taken >= SEATS) return { state: "full", game };
  return { state: "open", game };
}

export type JoinOutcome = { status: "ok"; gameId: string } | { status: "full" | "over" | "removed" | "own_game" | "missing" };

/** Joins the game a link opens (booth_join): a seat, and the partner's own draft of the game. */
export async function joinByLink(guestId: string, token: string, client?: Queryable): Promise<JoinOutcome> {
  const invite = await queryOne<{ game_id: string }>("select game_id from booth_invites where token_hash = $1", [tokenHash(token)], client);
  if (!invite) return { status: "missing" };
  const row = await queryOne<{ status: string }>("select status from public.booth_join($1, $2, 'link')", [guestId, invite.game_id], client);
  const status = row?.status ?? "missing";
  if (status === "ok") return { status: "ok", gameId: invite.game_id };
  return { status: status as Exclude<JoinOutcome["status"], "ok"> };
}

export interface PartnerBoard {
  game: LiveGame;
  /** The host's name, for the line, the mark and the pop-ups. */
  host: string;
}

/**
 * The partner's board for the host's game: the host's teams, players,
 * storylines and name picks, read through the partner's active membership,
 * with the partner's own board choice. Opening it turns the partner's own
 * copy of the game live (booth_start), never the host's. "ended" when the
 * host's game is over or the partner is no longer in it; null when there's no
 * such membership at all.
 */
export async function getPartnerBoard(guestId: string, hostGameId: string, client?: Queryable): Promise<PartnerBoard | "ended" | null> {
  if (!isTeamId(hostGameId)) return null;
  const member = await queryOne<{ state: string; host_id: string; status: string; host: string | null }>(
    `select m.state, m.host_id, ${STATUS_SQL} as status, (select u.name from users u where u.id = m.host_id) as host
       from booth_members m join called_games g on g.id = m.host_game_id and g.owner_id = m.host_id
      where m.host_game_id = $1 and m.guest_id = $2`,
    [hostGameId, guestId],
    client,
  );
  if (!member) return null;
  if (member.state !== "active" || member.status === "ended") return "ended";
  const started = await queryOne<{ status: string }>("select status from public.booth_start($1, $2)", [guestId, hostGameId], client);
  if (started?.status !== "ok") return "ended";
  // The host's game row, with the partner's own users row for the board they open this sport with.
  const row = await queryOne<LiveGameRow>(
    `select ${LIVE_GAME_COLUMNS}
       from called_games g join users u on u.id = $3
      where g.id = $1 and g.owner_id = $2 and not g.booth_guest and g.status in ('draft', 'live')`,
    [hostGameId, member.host_id, guestId],
    client,
  );
  if (!row) return "ended";
  const game = await liveBoard(member.host_id, row, client);
  if (!game) return "ended";
  return { game, host: nameOr(member.host, HOST_FALLBACK) };
}

/** The partner's Leave game. True when they were in it. */
export async function leaveGame(guestId: string, hostGameId: string, client?: Queryable): Promise<boolean> {
  if (!isTeamId(hostGameId)) return false;
  const row = await queryOne<{ left: boolean }>("select public.booth_leave($1, $2) as left", [guestId, hostGameId], client);
  return row?.left === true;
}

// -----------------------------------------------------------------------------
// The relay's check, on every stream and every post.
// -----------------------------------------------------------------------------

export type BoothRole =
  | { role: "host" | "partner"; name: string; host: string; state: "on" }
  | { role: "partner"; name: string; host: string; state: "ended" | "removed" }
  | { role: "host"; name: string; host: string; state: "ended" };

/**
 * Who `userId` is in the booth of `gameId`: its host, or a partner (active,
 * removed, or in a game that's over). Null for anyone else, so their stream
 * and posts are a 404.
 */
export async function boothRole(userId: string, gameId: string, client?: Queryable): Promise<BoothRole | null> {
  if (!isTeamId(gameId)) return null;
  const row = await queryOne<{ owner_id: string; status: string; host: string | null; me: string | null; state: string | null }>(
    `select g.owner_id, ${STATUS_SQL} as status,
            (select u.name from users u where u.id = g.owner_id) as host,
            (select u.name from users u where u.id = $2) as me,
            (select m.state from booth_members m where m.host_game_id = g.id and m.guest_id = $2) as state
       from called_games g where g.id = $1 and not g.booth_guest`,
    [gameId, userId],
    client,
  );
  if (!row) return null;
  const host = nameOr(row.host, HOST_FALLBACK);
  const over = row.status === "ended";
  if (row.owner_id === userId) return { role: "host", name: host, host, state: over ? "ended" : "on" };
  if (!row.state) return null;
  const name = nameOr(row.me, PARTNER_FALLBACK);
  if (row.state === "removed") return { role: "partner", name, host, state: "removed" };
  if (row.state !== "active" || over) return { role: "partner", name, host, state: "ended" };
  return { role: "partner", name, host, state: "on" };
}

/** Whether the owner's game has partners, for telling them it ended (End game, Delete). The host's name, or null. */
export async function hostWithPartners(ownerId: string, gameId: string, client?: Queryable): Promise<string | null> {
  if (!isTeamId(gameId)) return null;
  const row = await queryOne<{ host: string | null }>(
    `select (select u.name from users u where u.id = $1) as host
      where exists (select 1 from booth_members m where m.host_game_id = $2 and m.host_id = $1)`,
    [ownerId, gameId],
    client,
  );
  return row ? nameOr(row.host, HOST_FALLBACK) : null;
}
