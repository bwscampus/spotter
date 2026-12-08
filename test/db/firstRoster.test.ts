import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanReadFiles, planFirstTeam } from "@/lib/firstTeam";
import { cleanAboutYou, cleanHowHeard } from "@/lib/onboarding";
import { saveFirstTeam } from "@/lib/server/firstTeam";
import { finishPractice, saveAboutYou, saveHowHeard, skipFirstRoster, welcomeStepOf } from "@/lib/server/onboarding";

// Onboarding screen 3 (Dec 1) against a real Postgres: migration 0044's
// first_roster_at and who it marks done, the step each account is due, and the
// first team saved whole (team, players, stat lines, schedule, the mark) for
// the account it's given only. A throwaway database is made from every
// migration as the owner and dropped afterwards. Every name is made up.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_roster_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;
let before0044: { withTeam: string; without: string };

async function newUser(label: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved) values ($1, true) returning id", [`${label}-${randomUUID().slice(0, 8)}@example.com`]);
  return id;
}

/** saveFirstTeam's transaction, on the test's own connection. */
const inTransaction = async (fn: (client: pg.Client) => Promise<string>) => {
  await db.query("begin");
  try {
    const result = await fn(db);
    await db.query("commit");
    return result;
  } catch (error) {
    await db.query("rollback");
    throw error;
  }
};

const stepOf = (id: string) => welcomeStepOf(id, db);

beforeAll(async () => {
  admin = new pg.Client({ connectionString: ownerUrl });
  await admin.connect();
  await admin.query(`create database ${name}`);
  const url = new URL(ownerUrl);
  url.pathname = `/${name}`;
  db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  for (const file of FILES) {
    if (file.startsWith("0044_")) {
      before0044 = { withTeam: await newUser("had-team"), without: await newUser("no-team") };
      await db.query("insert into rosters (owner_id, school, sport, roster_key) values ($1, 'Old School', 'football', 'old school|football')", [
        before0044.withTeam,
      ]);
    }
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

const about = cleanAboutYou({ name: "Dana Ruiz", sports: ["football"], otherSports: "", roles: [] })!;
const NOT_NOW = { nameOnly: false, skipRest: true };
const CONTINUE = { nameOnly: false, skipRest: false };

describe("migration 0044", () => {
  it("marks screen 3 done for accounts that already have a team, and only those", async () => {
    const { rows } = await db.query("select id, first_roster_at from users where id = any($1)", [[before0044.withTeam, before0044.without]]);
    const at = Object.fromEntries(rows.map((row) => [row.id, row.first_roster_at]));
    expect(at[before0044.withTeam]).not.toBeNull();
    expect(at[before0044.without]).toBeNull();
  });
});

describe("the step each account is due", () => {
  it("goes 1, 2, practice, 3 with Continue, and screen 1's Not now still leaves practice and screen 3", async () => {
    const id = await newUser("steps");
    expect(await stepOf(id)).toBe("about");
    await saveAboutYou(id, about, CONTINUE, db);
    expect(await stepOf(id)).toBe("how-heard");
    await saveHowHeard(id, cleanHowHeard({ heard: "announcer", which: "" })!, db);
    // The practice step (Jed, Dec 6), then the roster.
    expect(await stepOf(id)).toBe("practice");
    expect(await finishPractice(id, db)).toBe(true);
    expect(await stepOf(id)).toBe("roster");

    const skipper = await newUser("skipper");
    await saveAboutYou(skipper, about, NOT_NOW, db);
    expect(await stepOf(skipper)).toBe("practice");
    await finishPractice(skipper, db);
    expect(await stepOf(skipper)).toBe("roster");
  });

  it("a booth partner skips screens 2 and 3, and the practice step", async () => {
    const id = await newUser("partner");
    await saveAboutYou(id, about, { nameOnly: true, skipRest: false }, db);
    expect(await stepOf(id)).toBeNull();
  });

  it("screen 3's Not now finishes onboarding without a team", async () => {
    const id = await newUser("not-now");
    await saveAboutYou(id, about, NOT_NOW, db);
    expect(await skipFirstRoster(id, db)).toBe(true);
    expect(await stepOf(id)).toBeNull();
    expect((await db.query("select count(*)::int as n from rosters where owner_id = $1", [id])).rows[0].n).toBe(0);
  });
});

describe("saveFirstTeam", () => {
  const files = cleanReadFiles([
    {
      index: 0,
      kinds: ["roster", "stats", "schedule"],
      team: { school: "Lakeview", mascot: "Lakers", level: "varsity", sport: "Football", sportCode: "football", season: "2026-27" },
      players: [
        { number: "0", first: "Marcus", last: "Okafor", position: "QB", grade: "Sr.", height: "6'1\"", weight: "185", pronunciation: null, unsure: false },
        {
          number: "00",
          first: "Dante",
          last: "Velasquez",
          position: "WR",
          grade: "Jr.",
          height: null,
          weight: null,
          pronunciation: "vel-ah-SKEZ",
          unsure: false,
        },
      ],
      stats: [{ name: "Receiving", columns: ["REC", "YDS"], rows: [{ number: "00", first: "Dante", last: "Velasquez", values: ["38", "612"] }] }],
      schedule: [{ date: "2026-08-21", opponent: "Harbor Point", score: "W 28-14", site: "away", league: false }],
    },
  ]);
  const choice = { name: "Lakeview", mascot: "Lakers", sport: "football" as const, season: "2026-27" };

  it("saves the team, its players and schedule, and marks screen 3 done, for that account only", async () => {
    const id = await newUser("first-team");
    const other = await newUser("other");
    const planned = planFirstTeam(choice, files);
    if (!planned.ok) throw new Error("no plan");
    const saved = await saveFirstTeam(id, planned.plan, inTransaction);
    if (!saved.ok) throw new Error(saved.message ?? "not saved");

    const team = (await db.query("select owner_id, school, mascot, sport, level, season from rosters where id = $1", [saved.teamId])).rows[0];
    expect(team).toEqual({ owner_id: id, school: "Lakeview", mascot: "Lakers", sport: "football", level: "varsity", season: "2026-27" });
    const players = (
      await db.query("select jersey, last_name, pronunciations, season_lines from roster_players where roster_id = $1 order by sort_order", [saved.teamId])
    ).rows;
    expect(players).toEqual([
      { jersey: "0", last_name: "Okafor", pronunciations: [], season_lines: [] },
      { jersey: "00", last_name: "Velasquez", pronunciations: ["vel-ah-SKEZ"], season_lines: ["Receiving: REC 38, YDS 612"] },
    ]);
    const games = (
      await db.query("select owner_id, game_date::text, opponent, site, team_score, opponent_score from schedule_games where team_id = $1", [saved.teamId])
    ).rows;
    expect(games).toEqual([{ owner_id: id, game_date: "2026-08-21", opponent: "Harbor Point", site: "A", team_score: 28, opponent_score: 14 }]);
    expect(await stepOf(id)).not.toBe("roster");
    expect((await db.query("select count(*)::int as n from rosters where owner_id = $1", [other])).rows[0].n).toBe(0);
  });

  it("the same team saved again replaces it, never a second copy", async () => {
    const id = await newUser("twice");
    const planned = planFirstTeam(choice, files);
    if (!planned.ok) throw new Error("no plan");
    const first = await saveFirstTeam(id, planned.plan, inTransaction);
    const again = await saveFirstTeam(id, { ...planned.plan, players: planned.plan.players.slice(0, 1) }, inTransaction);
    if (!first.ok || !again.ok) throw new Error("not saved");
    expect(again.teamId).toBe(first.teamId);
    expect((await db.query("select count(*)::int as n from rosters where owner_id = $1", [id])).rows[0].n).toBe(1);
    expect((await db.query("select count(*)::int as n from roster_players where roster_id = $1", [first.teamId])).rows[0].n).toBe(1);
  });

  it("says the database's own refusal, and saves nothing", async () => {
    const id = await newUser("refused");
    const planned = planFirstTeam(choice, files);
    if (!planned.ok) throw new Error("no plan");
    const tooLong = { ...planned.plan, roster: { ...planned.plan.roster, mascot: "x".repeat(81) } };
    expect(await saveFirstTeam(id, tooLong, inTransaction)).toEqual({ ok: false, message: expect.stringContaining("characters or fewer") });
    expect((await db.query("select count(*)::int as n from rosters where owner_id = $1", [id])).rows[0].n).toBe(0);
    expect(await stepOf(id)).toBe("about");
  });
});
