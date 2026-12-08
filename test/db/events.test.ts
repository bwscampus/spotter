import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseBatch } from "@/lib/analytics/events";
import { accounts, feedback, funnel, northStar } from "@/lib/server/repo/admin";
import { insertEvents, record } from "@/lib/server/repo/events";
import { saveFeedback } from "@/lib/server/repo/feedback";

// Analytics and the plan fields against a real Postgres (0055; Dec 6): the
// spec's names go in and the old ones don't, a visitor's four events go in with
// no account and nothing else does, sign-up counts once, and the first 12
// accounts to finish sign-up's first screen are free forever. A throwaway
// database is made from every migration and dropped afterwards.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_events_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
const SESSION = "0b8f9f5e-7c1d-4f7a-9d3e-2a1b3c4d5e6f";
let admin: pg.Client;
let db: pg.Client;

async function newUser(label: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved) values ($1, true) returning id", [`${label}-${randomUUID().slice(0, 8)}@example.com`]);
  return id;
}

const names = async (owner: string | null) =>
  (await db.query<{ name: string }>("select name from app_events where owner_id is not distinct from $1 order by id", [owner])).rows.map((r) => r.name);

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

describe("app_events", () => {
  it("records the spec's names with their codes, and refuses the old dotted ones", async () => {
    const owner = await newUser("events");
    await record(owner, "game_started", { sport: "basketball", how: "spot", school: "Harbor Point" }, { client: db, env: "preview" });
    const { rows } = await db.query("select name, env, props, session_id from app_events where owner_id = $1", [owner]);
    expect(rows).toEqual([
      { name: "game_started", env: "preview", props: { sport: "basketball", how: "spot" }, session_id: "00000000-0000-0000-0000-000000000000" },
    ]);
    await expect(
      db.query("insert into app_events (owner_id, name, env, app_version, session_id) values ($1, 'game.started', 'preview', 'x', $2)", [owner, SESSION]),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("records nothing when there's no environment to keep it for", async () => {
    const owner = await newUser("nowhere");
    await record(owner, "game_ended", {}, { client: db, env: null });
    expect(await names(owner)).toEqual([]);
  });

  it("counts sign-up once per account", async () => {
    const owner = await newUser("signup");
    await record(owner, "signup_completed", { method: "google" }, { client: db, env: "preview" });
    await record(owner, "signup_completed", { method: "google" }, { client: db, env: "preview" });
    expect(await names(owner)).toEqual(["signup_completed"]);
  });

  it("keeps a visitor's four events with no account, and nothing else without one", async () => {
    const before = (await names(null)).length;
    const batch = parseBatch(
      {
        session_id: SESSION,
        events: [
          { name: "home_viewed", at: new Date().toISOString(), props: { device: "phone" } },
          { name: "board_printed", at: new Date().toISOString(), props: {} },
          { name: "signup_started", at: new Date().toISOString(), props: {} },
        ],
      },
      new Date(),
      false,
    )!;
    expect(await insertEvents(null, batch.sessionId, batch.events, "production", db)).toBe(2);
    expect((await names(null)).slice(before)).toEqual(["home_viewed", "signup_started"]);
    await expect(
      db.query("insert into app_events (owner_id, name, env, app_version, session_id) values (null, 'game_started', 'preview', 'x', $1)", [SESSION]),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("inserts a signed-in batch under the session's account", async () => {
    const owner = await newUser("batch");
    const batch = parseBatch(
      { session_id: SESSION, events: [{ name: "board_printed", at: new Date().toISOString(), props: { kind: "partner" } }] },
      new Date(),
      true,
    )!;
    expect(await insertEvents(owner, batch.sessionId, batch.events, "preview", db)).toBe(1);
    expect(await names(owner)).toEqual(["board_printed"]);
  });
});

describe("feedback_answers", () => {
  it("keeps an announcer's own words, 1 to 280 characters, and goes with the account", async () => {
    const owner = await newUser("feedback");
    await db.query("insert into feedback_answers (owner_id, question, answer) values ($1, 'upload', 'A stats sheet from MaxPreps')", [owner]);
    await expect(db.query("insert into feedback_answers (owner_id, question, answer) values ($1, 'upload', '   ')", [owner])).rejects.toMatchObject({
      code: "23514",
    });
    await expect(db.query("insert into feedback_answers (owner_id, question, answer) values ($1, 'other', 'x')", [owner])).rejects.toMatchObject({
      code: "23514",
    });
    await db.query("delete from users where id = $1", [owner]);
    expect((await db.query("select 1 from feedback_answers where owner_id = $1", [owner])).rowCount).toBe(0);
  });
});

describe("plan fields", () => {
  it("start free, and the first 12 accounts to finish sign-up's first screen are free forever", async () => {
    await db.query("update users set free_forever = false");
    await db.query("alter sequence free_forever_places restart");
    const already = Number((await db.query("select count(*) from users where free_forever")).rows[0].count);
    expect(already).toBe(0);
    const ids: string[] = [];
    for (let i = 0; i < 13; i++) ids.push(await newUser(`early-${i}`));
    const { rows: fresh } = await db.query("select plan, game_passes, free_forever, stripe_customer_id from users where id = $1", [ids[0]]);
    expect(fresh[0]).toEqual({ plan: "free", game_passes: 0, free_forever: false, stripe_customer_id: null });
    for (const id of ids) await db.query("update users set onboarded_at = now() where id = $1", [id]);
    const { rows } = await db.query<{ id: string; free_forever: boolean }>("select id, free_forever from users where id = any($1)", [ids]);
    const free = new Map(rows.map((r) => [r.id, r.free_forever]));
    expect(ids.slice(0, 12).every((id) => free.get(id))).toBe(true);
    expect(free.get(ids[12])).toBe(false);
    // Finishing again changes nothing.
    await db.query("update users set onboarded_at = null where id = $1", [ids[12]]);
    await db.query("update users set onboarded_at = now() where id = $1", [ids[12]]);
    expect((await db.query("select free_forever from users where id = $1", [ids[12]])).rows[0].free_forever).toBe(false);
    // A deleted early account doesn't free its place.
    await db.query("delete from users where id = $1", [ids[0]]);
    const late = await newUser("late");
    await db.query("update users set onboarded_at = now() where id = $1", [late]);
    expect((await db.query("select free_forever from users where id = $1", [late])).rows[0].free_forever).toBe(false);
  });

  it("lets the database owner (a superuser) set a plan field and make an admin", async () => {
    const owner = await newUser("owner-sets");
    await db.query("update users set plan = 'pro', game_passes = 3, is_admin = true where id = $1", [owner]);
    expect((await db.query("select plan, game_passes, is_admin from users where id = $1", [owner])).rows[0]).toEqual({
      plan: "pro",
      game_passes: 3,
      is_admin: true,
    });
  });

  it("refuses a plan or a Stripe id that isn't one", async () => {
    const owner = await newUser("plan");
    await expect(db.query("update users set plan = 'gold' where id = $1", [owner])).rejects.toMatchObject({ code: "23514" });
    await expect(db.query("update users set stripe_customer_id = 'card_123' where id = $1", [owner])).rejects.toMatchObject({ code: "23514" });
    await expect(db.query("update users set game_passes = -1 where id = $1", [owner])).rejects.toMatchObject({ code: "23514" });
  });
});

describe("the admin's reads", () => {
  /** An ended game of the owner's that ran `minutes`, ending `daysAgo` days ago. */
  async function endedGame(owner: string, minutes: number, daysAgo: number, guest = false): Promise<string> {
    const {
      rows: [{ id }],
    } = await db.query(
      `insert into called_games (owner_id, status, started_at, ended_at, game_date, sport, booth_guest, home_school, away_school)
       values ($1, 'ended', now() - make_interval(days => $2, mins => $3), now() - make_interval(days => $2), current_date, 'basketball', $4, 'Harbor Point', 'Linden Grove')
       returning id`,
      [owner, daysAgo, minutes, guest],
    );
    return id;
  }

  it("counts announcers whose second full game ended, by when it ended", async () => {
    const before = await northStar(db);
    const recent = await newUser("star-recent");
    await endedGame(recent, 90, 20);
    await endedGame(recent, 5, 3); // too short to count
    await endedGame(recent, 75, 2);
    const older = await newUser("star-older");
    await endedGame(older, 60, 60);
    await endedGame(older, 60, 45);
    const partner = await newUser("star-partner");
    await endedGame(partner, 60, 2, true);
    await endedGame(partner, 60, 1, true);
    const after = await northStar(db);
    expect({ week: after.week - before.week, month: after.month - before.month, allTime: after.allTime - before.allTime }).toEqual({
      week: 1,
      month: 1,
      allTime: 2,
    });
  });

  it("gives the funnel in the spec's order, counting each account or visit once", async () => {
    const owner = await newUser("funnel");
    await record(owner, "board_printed", {}, { client: db, env: "production" });
    await record(owner, "board_printed", {}, { client: db, env: "production" });
    const steps = await funnel("production", db);
    expect(steps[0].name).toBe("home_viewed");
    expect(steps.find((s) => s.name === "board_printed")).toMatchObject({ week: 1, month: 1 });
    expect(steps.find((s) => s.name === "home_viewed")!.month).toBeGreaterThanOrEqual(1);
  });

  it("lists accounts with their counts, and the answers with whose they are", async () => {
    const owner = await newUser("listed");
    const game = await endedGame(owner, 80, 1);
    expect(await saveFeedback(owner, "hard", "Finding the sixth man fast", game, db)).toBe(true);
    const row = (await accounts(db)).find((a) => a.id === owner)!;
    expect(row).toMatchObject({ games: 1, fullGames: 1, teams: 0, partnerGames: 0 });
    expect((await feedback(db))[0]).toMatchObject({ question: "hard", answer: "Finding the sixth man fast" });
  });

  it("keeps an answer about another account's game nowhere", async () => {
    const owner = await newUser("feedback-owner");
    const other = await newUser("feedback-other");
    const game = await endedGame(other, 80, 1);
    expect(await saveFeedback(owner, "hard", "Something", game, db)).toBe(false);
    expect(await saveFeedback(owner, "hard", "Something", "not-a-game", db)).toBe(false);
    expect(await saveFeedback(owner, "upload", "A program photo", null, db)).toBe(true);
  });
});

describe("deleteAccount", () => {
  it("removes every row the account owns, and leaves another account alone", async () => {
    const { deleteAccount } = await import("@/lib/server/repo/account");
    const owner = await newUser("delete-me");
    const other = await newUser("keep-me");
    for (const id of [owner, other]) {
      const {
        rows: [{ id: team }],
      } = await db.query(
        "insert into rosters (owner_id, school, mascot, sport, season, roster_key) values ($1, 'Harbor Point', 'Mariners', 'basketball', '2026-27', $2) returning id",
        [id, `hp-${randomUUID().slice(0, 6)}|basketball`],
      );
      await db.query(
        "insert into roster_players (roster_id, owner_id, sort_order, jersey, first_name, last_name) values ($1, $2, 0, '4', 'Jeremiah', 'Okonkwo')",
        [team, id],
      );
      await record(id, "board_built", {}, { client: db, env: "preview" });
      await db.query("insert into feedback_answers (owner_id, question, answer) values ($1, 'upload', 'A program')", [id]);
    }
    await deleteAccount(owner, db);

    // Every public table with an owner_id or user_id column has nothing left of the deleted account.
    const { rows: tables } = await db.query<{ table_name: string; column_name: string }>(
      `select table_name, column_name from information_schema.columns
        where table_schema = 'public' and column_name in ('owner_id', 'user_id')
          and table_name in (select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE')`,
    );
    expect(tables.length).toBeGreaterThan(10);
    for (const { table_name, column_name } of tables) {
      const { rowCount } = await db.query(`select 1 from public.${table_name} where ${column_name}::text = $1`, [owner]);
      expect(rowCount, table_name).toBe(0);
    }
    expect((await db.query("select 1 from users where id = $1", [owner])).rowCount).toBe(0);
    expect((await db.query("select 1 from rosters where owner_id = $1", [other])).rowCount).toBe(1);
    expect((await db.query("select 1 from app_events where owner_id = $1", [other])).rowCount).toBe(1);
  });
});
