import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { activityData, homeData } from "@/lib/server/repo/home";

// Home against a real Postgres (0048): the next games, the first-game
// checklist ticked only by what the account really did, and the times of its
// activity, all for the owner only. A throwaway database is made from every
// migration and dropped afterwards. Every name is made up.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_home_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;

async function newUser(label: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved) values ($1, true) returning id", [`${label}-${randomUUID().slice(0, 8)}@example.com`]);
  return id;
}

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

async function newTeam(owner: string, school: string): Promise<string> {
  return (
    await db.query(
      "insert into rosters (owner_id, school, mascot, sport, season, roster_key) values ($1, $2, 'Mariners', 'basketball', '2026-27', $3) returning id",
      [owner, school, `${school.toLowerCase()}-${randomUUID().slice(0, 6)}|basketball`],
    )
  ).rows[0].id;
}

async function draft(owner: string, home: string, away: string, startsAt: Date): Promise<string> {
  return (
    await db.query(
      `insert into called_games (owner_id, status, started_at, game_date, home_roster_id, away_roster_id, sport, starts_at, time_zone)
       values ($1, 'draft', null, $2::date, $3, $4, 'basketball', $5, 'America/Chicago') returning id`,
      [owner, startsAt.toISOString().slice(0, 10), home, away, startsAt],
    )
  ).rows[0].id;
}

const HOUR = 60 * 60 * 1000;

describe("homeData", () => {
  it("a new account: only Account created, nothing upcoming, no activity", async () => {
    const owner = await newUser("new");
    const data = await homeData(owner, Date.now(), db);
    expect(data.checklist).toEqual({ roster: false, game: false, invite: false });
    expect(data.upcoming).toEqual([]);
    expect(await activityData(owner, db)).toEqual({ gamesCreated: [], gamesCalled: [], tilesShown: [], teamsCreated: [] });
  });

  it("ticks what was done, lists the upcoming games soonest first, and times the activity", async () => {
    const owner = await newUser("busy");
    await db.query("update users set name = 'Dana Reyes' where id = $1", [owner]);
    const home = await newTeam(owner, "Harbor Point");
    const away = await newTeam(owner, "Linden Grove");
    const now = Date.now();
    const later = await draft(owner, home, away, new Date(now + 72 * HOUR));
    const sooner = await draft(owner, away, home, new Date(now + 24 * HOUR));
    await draft(owner, home, away, new Date(now - 24 * HOUR)); // passed: not upcoming
    // The link copied or emailed (0054's shared_at), not just the Invite page opened.
    await db.query("insert into booth_invites (game_id, owner_id, code, shared_at) values ($1, $2, 'ABCD', now())", [sooner, owner]);

    const data = await homeData(owner, now, db);
    expect(data.name).toBe("Dana Reyes");
    expect(data.upcoming.map((g) => g.id)).toEqual([sooner, later]);
    expect(data.checklist).toEqual({ roster: true, game: true, invite: true });
    const activity = await activityData(owner, db);
    expect(activity.gamesCreated).toHaveLength(3);
    expect(activity.teamsCreated).toHaveLength(2);
  });

  it("drops the checklist once a game has been called, and counts its tiles", async () => {
    const owner = await newUser("called");
    await db.query(
      `insert into called_games (owner_id, status, started_at, ended_at, game_date, home_school, away_school, cards_shown)
       values ($1, 'ended', now() - interval '1 day', now() - interval '1 day', current_date - 1, 'A', 'B', 48)`,
      [owner],
    );
    const data = await homeData(owner, Date.now(), db);
    expect(data.checklist).toBeNull();
    const activity = await activityData(owner, db);
    expect(activity.gamesCalled).toHaveLength(1);
    expect(activity.tilesShown.map((e) => e.count)).toEqual([48]);
  });

  it("never counts another account's games or teams, or a booth partner's copy", async () => {
    const owner = await newUser("mine");
    const other = await newUser("theirs");
    const home = await newTeam(other, "Harbor Point");
    await draft(other, home, await newTeam(other, "Linden Grove"), new Date(Date.now() + HOUR));
    await db.query(
      "insert into called_games (owner_id, status, started_at, ended_at, game_date, home_school, away_school, booth_guest) values ($1, 'ended', now(), now(), current_date, 'A', 'B', true)",
      [owner],
    );
    const data = await homeData(owner, Date.now(), db);
    expect(data.upcoming).toEqual([]);
    expect(data.checklist).toEqual({ roster: false, game: false, invite: false });
    const activity = await activityData(owner, db);
    expect(activity.gamesCreated).toEqual([]);
    expect(activity.gamesCalled).toEqual([]);
  });

  it("keeps tonight's game after its start time, and shows a live one apart from the rest (Jed, Dec 30)", async () => {
    const owner = await newUser("tonight");
    const home = await newTeam(owner, "Harbor Point");
    const away = await newTeam(owner, "Linden Grove");
    const now = Date.now();
    const late = await draft(owner, home, away, new Date(now - HOUR));
    const on = await draft(owner, away, home, new Date(now - 2 * HOUR));
    await db.query("update called_games set status = 'live', started_at = now(), home_school = 'A', away_school = 'B' where id = $1", [on]);
    const data = await homeData(owner, now, db);
    expect(data.live.map((g) => g.id)).toEqual([on]);
    expect(data.upcoming.map((g) => g.id)).toEqual([late]);
  });

  it("ticks Roster uploaded only for a team that's there: skipping that step isn't one (Jed, Dec 30)", async () => {
    const owner = await newUser("skipped");
    // What Skip does: the step is behind them, with no team made.
    await db.query("update users set first_roster_at = now() where id = $1", [owner]);
    expect((await homeData(owner, Date.now(), db)).checklist).toEqual({ roster: false, game: false, invite: false });
    await newTeam(owner, "Harbor Point");
    expect((await homeData(owner, Date.now(), db)).checklist).toEqual({ roster: true, game: false, invite: false });
  });
});
