import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getPool } from "@/lib/server/db";

// GET /api/stats/today against a real Postgres (Jed's Mac widget, Dec 18): the
// three counts since midnight in Los Angeles, the second on either side of that
// midnight, a partner's copy of a game left out, and only production's
// home_viewed sessions counted once each. A throwaway database is made from
// every migration and dropped afterwards, so every count here is exact.

// connection() only works inside a running request; here it just returns.
vi.mock("next/server", () => ({ connection: async () => undefined }));

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_stats_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
const TOKEN = "a-made-up-stats-token-for-tests-0123456789";
let admin: pg.Client;
let db: pg.Client;
let GET: (request: Request) => Promise<Response>;

/** Midnight in Los Angeles today, from the database's clock, and the date it falls on. */
async function laMidnight(): Promise<{ start: string; day: string }> {
  const {
    rows: [row],
  } = await db.query<{ start: string; day: string }>(
    `select (date_trunc('day', now() at time zone 'America/Los_Angeles') at time zone 'America/Los_Angeles')::text as start,
            (now() at time zone 'America/Los_Angeles')::date::text as day`,
  );
  return row;
}

async function newUser(createdAt: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved, created_at) values ($1, true, $2::timestamptz) returning id", [
    `stats-${randomUUID().slice(0, 8)}@example.com`,
    createdAt,
  ]);
  return id;
}

/** A game that ended at `endedAt` (an hour after it started), or, with `ended: false`, one made then and never called. */
async function newGame(owner: string, endedAt: string, more: { booth?: boolean; ended?: boolean } = {}): Promise<void> {
  if (more.ended === false) {
    await db.query(
      `insert into called_games (owner_id, status, started_at, game_date, sport, booth_guest, created_at)
       values ($1, 'draft', null, '2030-01-01', 'basketball', $2, $3::timestamptz)`,
      [owner, more.booth ?? false, endedAt],
    );
    return;
  }
  await db.query(
    `insert into called_games (owner_id, status, started_at, ended_at, game_date, sport, booth_guest, created_at, home_school, away_school)
     values ($1, 'ended', $3::timestamptz - interval '1 hour', $3::timestamptz, ($3::timestamptz)::date, 'basketball', $2, $3::timestamptz - interval '2 hours', 'Ashford Glen', 'Kettle Creek')`,
    [owner, more.booth ?? false, endedAt],
  );
}

async function visit(at: string, session: string, more: { env?: string; event?: string } = {}): Promise<void> {
  await db.query("insert into app_events (owner_id, name, env, app_version, session_id, at) values (null, $1, $2, 'test', $3, $4::timestamptz)", [
    more.event ?? "home_viewed",
    more.env ?? "production",
    session,
    at,
  ]);
}

/** A moment `seconds` after (or before, if negative) the LA midnight that today began with. */
async function around(start: string, seconds: number): Promise<string> {
  const {
    rows: [{ at }],
  } = await db.query<{ at: string }>("select ($1::timestamptz + make_interval(secs => $2))::text as at", [start, seconds]);
  return at;
}

const get = (authorization?: string) => GET(new Request("http://localhost/api/stats/today", { headers: authorization ? { authorization } : {} }));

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
  // The route reads through the app's pool: point it at this database.
  process.env.DATABASE_URL = url.toString();
  process.env.STATS_TOKEN = TOKEN;
  ({ GET } = await import("@/app/api/stats/today/route"));
}, 120_000);

afterAll(async () => {
  if (process.env.DATABASE_URL)
    await getPool()
      .end()
      .catch(() => undefined);
  await db?.end();
  await admin?.query(`drop database if exists ${name} with (force)`);
  await admin?.end();
});

describe("GET /api/stats/today", () => {
  afterEach(() => {
    process.env.STATS_TOKEN = TOKEN;
  });

  it("answers 404 with no token, a wrong one or a short one, however much data there is", async () => {
    expect((await get()).status).toBe(404);
    expect((await get(`Bearer ${TOKEN}x`)).status).toBe(404);
    expect((await get("Bearer short")).status).toBe(404);
    process.env.STATS_TOKEN = "short";
    expect((await get("Bearer short")).status).toBe(404);
  });

  it("counts zero on an empty day, with today's date in Los Angeles", async () => {
    const response = await get(`Bearer ${TOKEN}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const { day } = await laMidnight();
    expect(await response.json()).toEqual({ day, signups: 0, games: 0, visitors: 0 });
    // The date is also what the calendar says in Los Angeles, worked out outside the database.
    expect(day).toBe(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date()));
  });

  it("starts at Los Angeles midnight: the second before is yesterday's, the second after is today's", async () => {
    const { start, day } = await laMidnight();
    // The start really is 00:00 on the clock in Los Angeles.
    const {
      rows: [{ clock }],
    } = await db.query<{ clock: string }>("select ($1::timestamptz at time zone 'America/Los_Angeles')::time::text as clock", [start]);
    expect(clock).toBe("00:00:00");

    const before = await around(start, -1);
    const exactly = start;
    const after = await around(start, 1);

    // Sign-ups: only the last two are today's.
    for (const at of [before, exactly, after]) await newUser(at);
    // Games called (ended): same, with a partner's copy on each side left out as well.
    const host = await newUser(before);
    for (const at of [before, exactly, after]) await newGame(host, at);
    for (const at of [before, exactly, after]) await newGame(host, at, { booth: true });
    // Visitors: three sessions around the line, one of them twice, and a fourth that came back on the same session.
    const [a, b, c] = [randomUUID(), randomUUID(), randomUUID()];
    await visit(before, a);
    await visit(exactly, b);
    await visit(after, c);
    await visit(after, c);
    await visit(await around(start, 60), b);

    const response = await get(`Bearer ${TOKEN}`);
    expect(await response.json()).toEqual({ day, signups: 2, games: 2, visitors: 2 });
  });

  it("leaves out a partner's copy of a game, a game not called yet, other events, and anything not from production", async () => {
    const { start, day } = await laMidnight();
    const at = await around(start, 120);
    const owner = await newUser(await around(start, -3600));
    await newGame(owner, at, { booth: true });
    await newGame(owner, at, { booth: true });
    // Made or scheduled today but not called yet: not a game called.
    await newGame(owner, at, { ended: false });
    await visit(at, randomUUID(), { env: "preview" });
    await visit(at, randomUUID(), { event: "signup_started" });
    await visit(at, randomUUID(), { event: "demo_tried" });

    // The two partner copies, the uncalled game, the preview visit and the other two events changed nothing: still the last test's counts.
    expect(await (await get(`Bearer ${TOKEN}`)).json()).toEqual({ day, signups: 2, games: 2, visitors: 2 });
  });

  it("counts a new account, a game ended and a visitor just now", async () => {
    const { day } = await laMidnight();
    const owner = await newUser(new Date().toISOString());
    await newGame(owner, new Date().toISOString());
    await visit(new Date().toISOString(), randomUUID());

    expect(await (await get(`Bearer ${TOKEN}`)).json()).toEqual({ day, signups: 3, games: 3, visitors: 3 });
  });

  it("answers counts and a date only: no ids, emails or names", async () => {
    const body = await (await get(`Bearer ${TOKEN}`)).json();
    expect(Object.keys(body).sort()).toEqual(["day", "games", "signups", "visitors"]);
  });
});
