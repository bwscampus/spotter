import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { linkToken } from "@/lib/server/booth/link";
import {
  boothRole,
  countInviteEmail,
  findInvite,
  getInvite,
  getPartnerBoard,
  hostWithPartners,
  INVITE_EMAILS_PER_HOUR,
  joinByLink,
  leaveGame,
  markShared,
  newLink,
  removePartner,
} from "@/lib/server/repo/booth";
import { partnersAround } from "@/lib/server/repo/emails";
import { deleteGame, listGames } from "@/lib/server/repo/games";
import { homeData } from "@/lib/server/repo/home";

// The booth-partner invite against a real Postgres (0054; SPEC, Booth Partner
// Invite; Jed, Dec 6): the game's link, two seats, Remove, Leave game, the
// partner's board read through their membership and never the host's game
// started by it, the host's end, the partner's completed row, the "Email it"
// limit and the partner's 90-minute email. A throwaway database is made from
// every migration and dropped afterwards. Every name is made up.

process.env.BETTER_AUTH_SECRET ||= "booth-db-test-secret-long-enough-for-hmac";

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_booth_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;

async function newUser(label: string, more: { name?: string | null; reminders?: boolean } = {}): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, name, approved, email_verified, reminder_emails) values ($1, $2, true, true, $3) returning id", [
    `${label}-${randomUUID().slice(0, 8)}@example.com`,
    more.name === undefined ? label : more.name,
    more.reminders ?? true,
  ]);
  return id;
}

async function newTeam(owner: string, school: string, mascot: string, last: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query(
    "insert into rosters (owner_id, school, mascot, sport, season, roster_key) values ($1, $2, $3, 'basketball', '2026-27', $4) returning id",
    [owner, school, mascot, `${school.toLowerCase()}-${randomUUID().slice(0, 6)}|basketball`],
  );
  await db.query("insert into roster_players (roster_id, owner_id, sort_order, jersey, first_name, last_name) values ($1, $2, 0, '4', 'Jordan', $3)", [
    id,
    owner,
    last,
  ]);
  return id;
}

/** The host's scheduled game, Kettle Creek Comets at Ashford Glen Falcons, starting `startsAt`. */
async function hostGame(owner: string, startsAt = new Date(Date.now() + 3 * 86_400_000)): Promise<string> {
  const home = await newTeam(owner, "Ashford Glen", "Falcons", "Pruitt");
  const away = await newTeam(owner, "Kettle Creek", "Comets", "Okafor");
  const {
    rows: [{ id }],
  } = await db.query(
    `insert into called_games (owner_id, status, started_at, game_date, home_roster_id, away_roster_id, sport, starts_at, time_zone, neutral_site)
     values ($1, 'draft', null, ($2::timestamptz at time zone 'America/Chicago')::date, $3, $4, 'basketball', $2, 'America/Chicago', false) returning id`,
    [owner, startsAt, home, away],
  );
  return id;
}

/** The host's game with its link made, as the Invite page makes it. */
async function invited(host: string, startsAt?: Date): Promise<{ game: string; token: string }> {
  const game = await hostGame(host, startsAt);
  const invite = await getInvite(host, game, db);
  return { game, token: invite!.token! };
}

/** The host starts the game (live screen) and, for endGame, ends it. */
const START_SQL =
  "started_at = coalesce(started_at, now()), home_school = coalesce(home_school, 'Ashford Glen'), away_school = coalesce(away_school, 'Kettle Creek')";
const startGame = (game: string) => db.query(`update called_games set status = 'live', ${START_SQL} where id = $1`, [game]);
const endGame = (game: string) => db.query(`update called_games set status = 'ended', ended_at = now(), ${START_SQL} where id = $1`, [game]);
const statusOf = async (game: string) => (await db.query("select status from called_games where id = $1", [game])).rows[0]?.status ?? null;
const guestRowOf = async (host: string, guest: string) =>
  (await db.query("select guest_game_id from booth_members where host_game_id = $1 and guest_id = $2", [host, guest])).rows[0]?.guest_game_id ?? null;

beforeAll(async () => {
  admin = new pg.Client({ connectionString: ownerUrl });
  await admin.connect();
  await admin.query(`create database ${name}`);
  const url = new URL(ownerUrl);
  url.pathname = `/${name}`;
  db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  for (const file of FILES) {
    await db.query("begin");
    await db.query(readFileSync(new URL(file, DIR), "utf8"));
    await db.query("commit");
  }
}, 120_000);

afterAll(async () => {
  await db?.end();
  await admin?.query(`drop database if exists ${name} with (force)`);
  await admin?.end();
});

describe("the game's link", () => {
  it("is made once, the same on any laptop, and only for the owner's own scheduled game", async () => {
    const host = await newUser("Dana Reyes");
    const game = await hostGame(host);
    const first = await getInvite(host, game, db);
    expect(first?.token).toBe(linkToken(game, 1));
    expect((await getInvite(host, game, db))?.token).toBe(first?.token);
    expect(first?.game).toMatchObject({ home: "Ashford Glen Falcons", away: "Kettle Creek Comets", homeSchool: "Ashford Glen", host: "Dana Reyes" });
    const stranger = await newUser("Stranger");
    expect(await getInvite(stranger, game, db)).toBeNull();
    expect(await getInvite(host, "not-a-uuid", db)).toBeNull();
    expect(await getInvite(host, randomUUID(), db)).toBeNull();
  });

  it("says who's asking, and whether the viewer can join", async () => {
    const host = await newUser("Dana Reyes");
    const { token } = await invited(host);
    expect((await findInvite(null, token, db)).state).toBe("open");
    expect((await findInvite(host, token, db)).state).toBe("own");
    expect((await findInvite(null, "x".repeat(32), db)).state).toBe("bad");
    const nameless = await newUser("Nameless", { name: null });
    const other = await invited(nameless);
    expect((await findInvite(null, other.token, db)).game?.host).toBe("Your booth partner");
  });

  it("a game missing a team (its host deleted one) isn't ready to join, and isn't over", async () => {
    const host = await newUser("Dana Reyes");
    const { game, token } = await invited(host);
    await db.query("update called_games set away_roster_id = null where id = $1", [game]);
    expect((await findInvite(await newUser("Sam Ortiz"), token, db)).state).toBe("unready");
    expect((await findInvite(host, token, db)).state).toBe("own");
  });

  it("takes two partners, and a third finds it full", async () => {
    const host = await newUser("Dana Reyes");
    const { game, token } = await invited(host);
    const sam = await newUser("Sam Ortiz");
    const lee = await newUser("Lee Park");
    const kim = await newUser("Kim Lowe");
    expect(await joinByLink(sam, token, db)).toEqual({ status: "ok", gameId: game });
    expect((await findInvite(sam, token, db)).state).toBe("joined");
    // Joining again is the same seat.
    expect(await joinByLink(sam, token, db)).toEqual({ status: "ok", gameId: game });
    expect(await joinByLink(lee, token, db)).toEqual({ status: "ok", gameId: game });
    expect((await findInvite(kim, token, db)).state).toBe("full");
    expect(await joinByLink(kim, token, db)).toEqual({ status: "full" });
    expect(await joinByLink(host, token, db)).toEqual({ status: "own_game" });
    expect((await getInvite(host, game, db))?.partners.map((p) => p.name)).toEqual(["Sam Ortiz", "Lee Park"]);
    expect(await hostWithPartners(host, game, db)).toBe("Dana Reyes");
  });

  it("Make a new link: the old one stops working, and partners who joined stay in", async () => {
    const host = await newUser("Dana Reyes");
    const { game, token } = await invited(host);
    const sam = await newUser("Sam Ortiz");
    await joinByLink(sam, token, db);
    const next = await newLink(host, game, db);
    expect(next).toBe(linkToken(game, 2));
    expect((await findInvite(null, token, db)).state).toBe("bad");
    expect(await joinByLink(await newUser("Lee Park"), token, db)).toEqual({ status: "missing" });
    expect((await findInvite(null, next!, db)).state).toBe("open");
    expect((await getInvite(host, game, db))?.partners.map((p) => p.id)).toEqual([sam]);
    expect(await newLink(await newUser("Stranger"), game, db)).toBeNull();
  });
});

describe("the partner's board", () => {
  it("reads the host's teams through the membership, turns only the partner's own row live, and never starts the host's game", async () => {
    const host = await newUser("Dana Reyes");
    const { game, token } = await invited(host);
    const sam = await newUser("Sam Ortiz");
    await joinByLink(sam, token, db);
    const board = await getPartnerBoard(sam, game, db);
    expect(board).not.toBeNull();
    expect(board).not.toBe("ended");
    if (board && board !== "ended") {
      expect(board.host).toBe("Dana Reyes");
      expect(JSON.stringify(board.game)).toContain("Pruitt");
      expect(JSON.stringify(board.game)).toContain("Okafor");
    }
    expect(await statusOf(game)).toBe("draft");
    expect(await statusOf(await guestRowOf(game, sam))).toBe("live");
  });

  it("is refused to anyone who isn't a partner, and for a foreign or made-up game", async () => {
    const host = await newUser("Dana Reyes");
    const { game } = await invited(host);
    const stranger = await newUser("Stranger");
    expect(await getPartnerBoard(stranger, game, db)).toBeNull();
    expect(await getPartnerBoard(stranger, randomUUID(), db)).toBeNull();
    expect(await getPartnerBoard(stranger, "nope", db)).toBeNull();
    expect(await boothRole(stranger, game, db)).toBeNull();
    expect(await boothRole(host, game, db)).toMatchObject({ role: "host", state: "on" });
  });
});

describe("Remove and Leave game", () => {
  it("Remove keeps an opened board as a completed game, and the link won't let them back in", async () => {
    const host = await newUser("Dana Reyes");
    const { game, token } = await invited(host);
    const sam = await newUser("Sam Ortiz");
    await joinByLink(sam, token, db);
    await getPartnerBoard(sam, game, db);
    const row = await guestRowOf(game, sam);
    // Only the host can remove.
    expect(await removePartner(sam, game, sam, db)).toBeNull();
    expect(await removePartner(host, game, sam, db)).toBe("Sam Ortiz");
    expect(await statusOf(row)).toBe("ended");
    expect((await findInvite(sam, token, db)).state).toBe("removed");
    expect(await joinByLink(sam, token, db)).toEqual({ status: "removed" });
    expect(await boothRole(sam, game, db)).toMatchObject({ role: "partner", state: "removed" });
    expect(await getPartnerBoard(sam, game, db)).toBe("ended");
    expect(await removePartner(host, game, sam, db)).toBeNull();
  });

  it("Leave game drops a board never opened, frees the seat, and they may join again", async () => {
    const host = await newUser("Dana Reyes");
    const { game, token } = await invited(host);
    const sam = await newUser("Sam Ortiz");
    await joinByLink(sam, token, db);
    const row = await guestRowOf(game, sam);
    expect(await leaveGame(sam, game, db)).toBe(true);
    expect(await statusOf(row)).toBeNull();
    expect(await leaveGame(sam, game, db)).toBe(false);
    expect((await findInvite(sam, token, db)).state).toBe("open");
    expect((await joinByLink(sam, token, db)).status).toBe("ok");
  });

  it("Leave game after opening the board, then back by the link: the same board again, not a second game", async () => {
    const host = await newUser("Dana Reyes");
    const { game, token } = await invited(host);
    const sam = await newUser("Sam Ortiz");
    await joinByLink(sam, token, db);
    await getPartnerBoard(sam, game, db);
    const row = await guestRowOf(game, sam);
    expect(await leaveGame(sam, game, db)).toBe(true);
    expect(await statusOf(row)).toBe("ended");
    expect((await joinByLink(sam, token, db)).status).toBe("ok");
    expect(await guestRowOf(game, sam)).toBe(row);
    expect(await statusOf(row)).toBe("live");
    const { rows } = await db.query("select count(*)::int as n from called_games where owner_id = $1", [sam]);
    expect(rows[0].n).toBe(1);
  });
});

describe("a scheduled game nobody started", () => {
  const passStart = (game: string) => db.query("update called_games set starts_at = now() - interval '13 hours' where id = $1", [game]);

  it("a board opened days early stays open until game day, through the daily stop", async () => {
    const host = await newUser("Dana Reyes");
    const { game, token } = await invited(host);
    const sam = await newUser("Sam Ortiz");
    await joinByLink(sam, token, db);
    await getPartnerBoard(sam, game, db);
    // Opened long ago: the old rule ended any partner board 12 hours after it opened.
    await db.query("update called_games set started_at = now() - interval '2 days' where id = $1", [await guestRowOf(game, sam)]);
    await db.query("select public.end_stale_booth_games()");
    expect(await statusOf(await guestRowOf(game, sam))).toBe("live");
    expect((await listGames(sam, db)).length).toBe(0);
  });

  it("is over for the booth 12 hours after its start: the link, the board and the partner's copy", async () => {
    const host = await newUser("Dana Reyes");
    const { game, token } = await invited(host);
    const sam = await newUser("Sam Ortiz");
    await joinByLink(sam, token, db);
    await getPartnerBoard(sam, game, db);
    const row = await guestRowOf(game, sam);
    await passStart(game);
    expect((await findInvite(null, token, db)).state).toBe("ended");
    expect(await joinByLink(await newUser("Lee Park"), token, db)).toEqual({ status: "over" });
    expect(await getPartnerBoard(sam, game, db)).toBe("ended");
    expect(await boothRole(sam, game, db)).toMatchObject({ role: "partner", state: "ended" });
    expect((await getInvite(host, game, db))?.token).toBeNull();
    expect(await newLink(host, game, db)).toBeNull();
    expect(await countInviteEmail(host, game, db)).toBeNull();
    // The daily stop: the partner's copy goes (the game was never called); the host's stays a scheduled game.
    await db.query("select public.end_stale_booth_games()");
    expect(await statusOf(row)).toBeNull();
    expect(await statusOf(game)).toBe("draft");
  });
});

describe("Home's checklist", () => {
  it("ticks Invite a booth partner when the link is copied or emailed, or someone joins, never for opening the page", async () => {
    const host = await newUser("Dana Reyes");
    const { game } = await invited(host);
    expect((await homeData(host, Date.now(), db)).checklist?.invite).toBe(false);
    await markShared(host, game, db);
    expect((await homeData(host, Date.now(), db)).checklist?.invite).toBe(true);
    // Another account's game changes nothing.
    const other = await newUser("Lee Park");
    await markShared(other, game, db);
    expect((await homeData(other, Date.now(), db)).checklist?.invite).toBe(false);

    const joined = await newUser("Kim Lowe");
    const second = await invited(joined);
    await joinByLink(await newUser("Sam Ortiz"), second.token, db);
    expect((await homeData(joined, Date.now(), db)).checklist?.invite).toBe(true);
  });
});

describe("the host ends the game", () => {
  it("partners' boards end, the link says the game is over, and the partner keeps a completed row with no recap", async () => {
    const host = await newUser("Dana Reyes");
    const { game, token } = await invited(host);
    const sam = await newUser("Sam Ortiz");
    const lee = await newUser("Lee Park");
    await joinByLink(sam, token, db);
    await joinByLink(lee, token, db);
    await getPartnerBoard(sam, game, db);
    const samRow = await guestRowOf(game, sam);
    const leeRow = await guestRowOf(game, lee);
    await startGame(game);
    await endGame(game);

    expect(await statusOf(samRow)).toBe("ended");
    // Lee never opened the board: nothing to keep.
    expect(await statusOf(leeRow)).toBeNull();
    expect((await findInvite(null, token, db)).state).toBe("ended");
    expect(await joinByLink(await newUser("Kim Lowe"), token, db)).toEqual({ status: "over" });
    expect(await boothRole(sam, game, db)).toMatchObject({ role: "partner", state: "ended" });
    expect(await getPartnerBoard(sam, game, db)).toBe("ended");
    expect(await getInvite(host, game, db)).toMatchObject({ token: null });

    const games = await listGames(sam, db);
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({ id: samRow, kind: "completed", guest: true, partner: true });
    expect(games[0].home.name).toBe("Ashford Glen Falcons");
    expect(games[0].away.name).toBe("Kettle Creek Comets");
    // The host's own list is unchanged by it: their game, with the partner mark.
    expect((await listGames(host, db)).map((g) => ({ id: g.id, guest: g.guest }))).toEqual([{ id: game, guest: undefined }]);
    // The partner can delete their own completed row; never the host's game.
    expect(await deleteGame(sam, game, db)).toBe(false);
    expect(await deleteGame(sam, samRow, db)).toBe(true);
    expect(await statusOf(game)).toBe("ended");
  });

  it("deleting the host's game ends the partners' boards the same way", async () => {
    const host = await newUser("Dana Reyes");
    const { game, token } = await invited(host);
    const sam = await newUser("Sam Ortiz");
    await joinByLink(sam, token, db);
    await getPartnerBoard(sam, game, db);
    const row = await guestRowOf(game, sam);
    expect(await deleteGame(host, game, db)).toBe(true);
    expect(await statusOf(row)).toBe("ended");
  });
});

describe("Email it", () => {
  it(`goes ${INVITE_EMAILS_PER_HOUR} times an hour per account, only for the owner's game that's still on`, async () => {
    const host = await newUser("Dana Reyes");
    const { game } = await invited(host);
    for (let i = 0; i < INVITE_EMAILS_PER_HOUR; i += 1) expect(await countInviteEmail(host, game, db)).toBe("sent");
    expect(await countInviteEmail(host, game, db)).toBe("limit");
    expect(await countInviteEmail(await newUser("Stranger"), game, db)).toBeNull();
    const { rows } = await db.query("select * from booth_invite_emails where owner_id = $1 limit 1", [host]);
    // A time and an account: never the address.
    expect(Object.keys(rows[0]).sort()).toEqual(["owner_id", "sent_at"]);
    await endGame(game);
    expect(await countInviteEmail(host, game, db)).toBeNull();
  });
});

describe("the partner's 90-minute email", () => {
  it("reads partners of games starting soon, under their own reminder switch", async () => {
    const now = new Date(Date.now() + 30 * 86_400_000);
    const host = await newUser("Dana Reyes");
    const { game, token } = await invited(host, new Date(now.getTime() + 60 * 60_000));
    const sam = await newUser("Sam Ortiz");
    const quiet = await newUser("Quiet Partner", { reminders: false });
    await joinByLink(sam, token, db);
    await joinByLink(quiet, token, db);
    const { games, emails } = await partnersAround(now, db);
    const mine = games.filter((g) => g.id === game);
    expect(mine.map((g) => g.partnerId)).toEqual([sam]);
    expect(mine[0]).toMatchObject({ home: "Ashford Glen", away: "Kettle Creek", timeZone: "America/Chicago" });
    expect(emails.get(sam)).toMatch(/^Sam Ortiz-/);
    expect(emails.has(quiet)).toBe(false);
    // Not once the partner leaves.
    await leaveGame(sam, game, db);
    expect((await partnersAround(now, db)).games.filter((g) => g.id === game)).toEqual([]);
  });
});
