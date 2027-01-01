import { randomUUID } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPool } from "@/lib/server/db";
import { runEmailJob } from "@/lib/server/emailJob";
import { claimSend, finishSend, gamesAround, MAX_ATTEMPTS, setEmailSwitch, tipsAccounts } from "@/lib/server/repo/emails";
import { endGame, startNewGame, startScheduledGame } from "@/lib/server/repo/games";

// The game-day email job against a real Postgres (0053; Jed, Dec 6): which
// games and accounts it finds, that each email is claimed and sent once, that
// a refused one is tried three times in all, and the one-click switches. A
// throwaway database is made from every migration and dropped afterwards.
// Every name and address is made up.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_emails_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;
const OUTBOX = join(mkdtempSync(join(tmpdir(), "statcast-emails-")), "outbox.jsonl");
const LA = "America/Los_Angeles";

async function newUser(label: string, more: { verified?: boolean } = {}): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved, email_verified) values ($1, true, $2) returning id", [
    `${label}-${randomUUID().slice(0, 8)}@example.com`,
    more.verified ?? true,
  ]);
  return id;
}

async function newTeam(owner: string, school: string, mascot: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query(
    "insert into rosters (owner_id, school, mascot, sport, season, roster_key) values ($1, $2, $3, 'basketball', '2026-27', $4) returning id",
    [owner, school, mascot, `${school.toLowerCase()}-${randomUUID().slice(0, 6)}|basketball`],
  );
  return id;
}

/** A scheduled game, Kettle Creek at Ashford Glen, at `startsAt` in Los Angeles. */
async function scheduled(owner: string, startsAt: string, more: { reminders?: boolean; booth?: boolean } = {}): Promise<string> {
  const home = await newTeam(owner, "Ashford Glen", "Falcons");
  const away = await newTeam(owner, "Kettle Creek", "Comets");
  const {
    rows: [{ id }],
  } = await db.query(
    `insert into called_games (owner_id, status, started_at, game_date, home_roster_id, away_roster_id, sport, starts_at, time_zone, neutral_site, reminders, booth_guest)
     values ($1, 'draft', null, ($2::timestamptz at time zone $3)::date, $4, $5, 'basketball', $2, $3, false, $6, $7) returning id`,
    [owner, startsAt, LA, home, away, more.reminders ?? true, more.booth ?? false],
  );
  // The trigger set "scheduled now"; these games were scheduled a week before.
  await db.query("update called_games set scheduled_at = starts_at - interval '7 days' where id = $1", [id]);
  return id;
}

const outbox = (): { kind: string; to: string; url: string; subject: string }[] =>
  existsSync(OUTBOX)
    ? readFileSync(OUTBOX, "utf8")
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line))
    : [];

const ENV = {
  APP_URL: "https://test.thestatcast.com",
  BETTER_AUTH_SECRET: "a-made-up-secret-for-the-email-job-tests-0123456789",
  EMAIL_REPLY_TO: "",
  MAILING_ADDRESS: "",
};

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
  // The job reads through the app's pool: point it at this database, and its emails at a file.
  process.env.DATABASE_URL = url.toString();
  process.env.EMAIL_OUTBOX = OUTBOX;
  process.env.RESEND_API_KEY = "";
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

describe("the games the job reads", () => {
  it("finds scheduled games near now, with the schools, and leaves out partner copies and unproved addresses", async () => {
    const owner = await newUser("reads");
    const id = await scheduled(owner, "2030-01-11T03:00:00Z");
    const booth = await scheduled(owner, "2030-01-11T03:00:00Z", { booth: true });
    const far = await scheduled(owner, "2030-01-20T03:00:00Z");
    const unproved = await newUser("unproved", { verified: false });
    const theirs = await scheduled(unproved, "2030-01-11T03:00:00Z");

    const { games, owners } = await gamesAround(new Date("2030-01-10T17:00:00Z"), db);
    const ids = games.map((game) => game.id);
    expect(ids).toContain(id);
    expect(ids).not.toContain(booth);
    expect(ids).not.toContain(far);
    expect(ids).not.toContain(theirs);
    expect(games.find((game) => game.id === id)).toMatchObject({
      home: "Ashford Glen",
      away: "Kettle Creek",
      timeZone: LA,
      status: "draft",
      recapSaved: false,
    });
    expect(owners.get(owner)).toMatchObject({ reminderEmails: true, recapEmails: true });
  });

  it("reads a game started on the spot once it ends, by when it started, in the zone of the latest scheduled game or Central (Jed, Dec 6)", async () => {
    const owner = await newUser("spot");
    const home = await newTeam(owner, "Harbor Point", "Mariners");
    const away = await newTeam(owner, "Linden Grove", "Lions");
    const made = await startNewGame(owner, { homeId: home, awayId: away, neutral: false, timeZone: "UTC" }, db);
    const spot = () => gamesAround(new Date(), db).then(({ games }) => games.find((game) => game.id === made!.id));

    // Still live: nothing to send yet.
    expect(await spot()).toBeUndefined();
    expect(await endGame(owner, made!.id, { tiles: 3, players: [] }, db)).toBe(true);
    const { rows } = await db.query("select started_at from called_games where id = $1", [made!.id]);
    expect(await spot()).toMatchObject({
      spot: true,
      status: "ended",
      startsAt: rows[0].started_at,
      timeZone: "America/Chicago",
      home: "Harbor Point",
      away: "Linden Grove",
      recapSaved: true,
    });

    // A game scheduled after the spot game ended doesn't move it (its day, the email's key, would change).
    const later = await scheduled(owner, "2030-01-11T03:00:00Z");
    await db.query("update called_games set scheduled_at = now() + interval '1 hour' where id = $1", [later]);
    expect(await spot()).toMatchObject({ timeZone: "America/Chicago" });
    // One scheduled before it ended is the account's zone at the time: the recap uses it.
    await db.query("update called_games set scheduled_at = (select ended_at from called_games where id = $2) - interval '1 day' where id = $1", [
      later,
      made!.id,
    ]);
    expect(await spot()).toMatchObject({ timeZone: LA });
  });

  it("reads a scheduled game that's live, so the day's first game is known", async () => {
    const owner = await newUser("live-first");
    const startsAt = new Date(Date.now() - 30 * 60 * 1000);
    const id = await scheduled(owner, startsAt.toISOString());
    expect(await startScheduledGame(owner, id, db)).toEqual({ outcome: "live", id });
    const { games } = await gamesAround(new Date(), db);
    expect(games.find((game) => game.id === id)).toMatchObject({ status: "live", spot: false, startsAt });
  });

  it("goes by the day a game was called when it was started on another day, so its recap isn't sent months late", async () => {
    const owner = await newUser("live-early");
    const id = await scheduled(owner, "2030-01-11T03:00:00Z");
    await startScheduledGame(owner, id, db);
    const around = async (at: Date) => (await gamesAround(at, db)).games.some((game) => game.id === id);
    expect(await around(new Date())).toBe(true);
    expect(await around(new Date("2030-01-11T03:30:00Z"))).toBe(false);
  });
});

describe("claims", () => {
  it("lets one run send an email, once", async () => {
    const owner = await newUser("claim");
    expect(await claimSend(owner, "day_before", "2030-01-10", db)).toBe(true);
    expect(await claimSend(owner, "day_before", "2030-01-10", db)).toBe(false);
    await finishSend(owner, "day_before", "2030-01-10", true, db);
    expect(await claimSend(owner, "day_before", "2030-01-10", db)).toBe(false);
    expect(await claimSend(owner, "pre_game", "2030-01-10", db)).toBe(true);
  });

  it("tries a refused email again, three times in all", async () => {
    const owner = await newUser("retry");
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      expect(await claimSend(owner, "recap", "2030-01-10", db)).toBe(true);
      await finishSend(owner, "recap", "2030-01-10", false, db);
    }
    expect(await claimSend(owner, "recap", "2030-01-10", db)).toBe(false);
  });

  it("goes with the account", async () => {
    const owner = await newUser("gone");
    await claimSend(owner, "tip", "1", db);
    await db.query("delete from users where id = $1", [owner]);
    const { rows } = await db.query("select 1 from email_sends where owner_id = $1", [owner]);
    expect(rows).toHaveLength(0);
  });
});

describe("the switches", () => {
  it("turns one kind off and on, for the one account", async () => {
    const owner = await newUser("switch");
    const other = await newUser("other");
    expect(await setEmailSwitch(owner, "tips", false, db)).toBe(true);
    expect(await setEmailSwitch(owner, "recaps", false, db)).toBe(true);
    const read = async (id: string) => (await db.query("select reminder_emails, recap_emails, tips_emails from users where id = $1", [id])).rows[0];
    expect(await read(owner)).toEqual({ reminder_emails: true, recap_emails: false, tips_emails: false });
    expect(await read(other)).toEqual({ reminder_emails: true, recap_emails: true, tips_emails: true });
    expect(await setEmailSwitch(owner, "tips", true, db)).toBe(true);
    expect((await read(owner)).tips_emails).toBe(true);
    expect(await setEmailSwitch(randomUUID(), "tips", false, db)).toBe(false);
  });

  it("keeps scheduled_at with the start time", async () => {
    const owner = await newUser("trigger");
    const id = await scheduled(owner, "2030-02-01T03:00:00Z");
    await db.query("update called_games set starts_at = '2030-02-02T03:00:00Z' where id = $1", [id]);
    const { rows } = await db.query("select scheduled_at > now() - interval '1 minute' as fresh from called_games where id = $1", [id]);
    expect(rows[0].fresh).toBe(true);
  });
});

describe("tips", () => {
  it("finds accounts with a game called and tips on", async () => {
    const owner = await newUser("tips");
    const home = await newTeam(owner, "Harbor Point", "Mariners");
    const away = await newTeam(owner, "Linden Grove", "Lions");
    const made = await startNewGame(owner, { homeId: home, awayId: away, neutral: false, timeZone: "UTC" }, db);
    await endGame(owner, made!.id, { tiles: 0, players: [] }, db);
    const never = await newUser("never-called");

    const accounts = await tipsAccounts(new Date(), db);
    const mine = accounts.find((account) => account.id === owner);
    expect(mine).toMatchObject({ calledAny: true, tipsSent: 0, lastTipAt: null, nextGameAt: null, sports: ["basketball"] });
    expect(mine?.lastGameAt).toBeInstanceOf(Date);
    expect(accounts.map((account) => account.id)).not.toContain(never);

    // A refused tip keeps its number until its tries run out, then counts.
    const read = async () => (await tipsAccounts(new Date(), db)).find((account) => account.id === owner)!;
    await claimSend(owner, "tip", "1", db);
    await finishSend(owner, "tip", "1", false, db);
    expect(await read()).toMatchObject({ tipsSent: 0, lastTipAt: null });
    for (let attempt = 2; attempt <= MAX_ATTEMPTS; attempt += 1) {
      expect(await claimSend(owner, "tip", "1", db)).toBe(true);
      await finishSend(owner, "tip", "1", false, db);
    }
    expect((await read()).tipsSent).toBe(1);
    expect((await read()).lastTipAt).toBeInstanceOf(Date);

    await setEmailSwitch(owner, "tips", false, db);
    expect((await tipsAccounts(new Date(), db)).map((account) => account.id)).not.toContain(owner);
  });
});

describe("the job", () => {
  it("sends the day-before email once, with a link that turns reminders off", async () => {
    const owner = await newUser("job");
    await scheduled(owner, "2030-03-01T03:00:00Z"); // Thursday Feb 28, 7 PM in Los Angeles
    const before = outbox().length;
    const now = new Date("2030-02-27T17:05:00Z"); // 9:05 AM the day before

    const first = await runEmailJob(now, ENV);
    expect(first.sent).toBeGreaterThanOrEqual(1);
    const mine = outbox()
      .slice(before)
      .filter((email) => email.to.startsWith("job-"));
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ kind: "day_before", subject: "Your board for Thursday, Kettle Creek at Ashford Glen, is ready" });
    expect(mine[0].url).toMatch(/^https:\/\/test\.thestatcast\.com\/unsubscribe\?t=/);

    const second = await runEmailJob(now, ENV);
    expect(second.skipped).toBeGreaterThanOrEqual(1);
    expect(outbox().filter((email) => email.to.startsWith("job-"))).toHaveLength(1);
  });

  it("holds tips until a mailing address is set", async () => {
    const owner = await newUser("held");
    const home = await newTeam(owner, "Harbor Point", "Mariners");
    const away = await newTeam(owner, "Linden Grove", "Lions");
    const made = await startNewGame(owner, { homeId: home, awayId: away, neutral: false, timeZone: "UTC" }, db);
    await endGame(owner, made!.id, { tiles: 0, players: [] }, db);
    // Two months on, at noon in Chicago.
    const later = new Date(Date.now() + 60 * 86_400_000);
    later.setUTCHours(18, 0, 0, 0);

    const held = await runEmailJob(later, ENV);
    expect(held.held).toBeGreaterThanOrEqual(1);
    const sent = await runEmailJob(later, { ...ENV, MAILING_ADDRESS: "1 Made-Up Way, Springfield" });
    expect(sent.sent).toBeGreaterThanOrEqual(1);
    expect(
      outbox()
        .filter((email) => email.to.startsWith("held-"))
        .map((email) => email.kind),
    ).toEqual(["tip"]);
  });
});
