import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import data from "@/lib/practice/basketball.json";
import { listGames, namesFor } from "@/lib/server/repo/games";
import { seedPractice } from "../../scripts/seedPractice.mjs";

// The practice seed (scripts/seedPractice.mjs) against a real Postgres: both
// made-up teams with their players, numbers, lines and schedules, through the
// app's own save functions, and their game as a scheduled game. Running it
// again replaces the teams instead of adding copies. A throwaway database is
// made from every migration and dropped afterwards.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_seed_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;

async function newUser(label: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved) values ($1, true) returning id", [`${label}-${randomUUID().slice(0, 8)}@example.com`]);
  return id;
}

async function count(sql: string, owner: string): Promise<number> {
  const {
    rows: [{ n }],
  } = await db.query<{ n: string }>(sql, [owner]);
  return Number(n);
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

describe("seedPractice", () => {
  it("saves both teams, their players, stats, lines, facts and schedules, dated", async () => {
    const owner = await newUser("seed");
    const { teams } = await seedPractice(db, owner, data, { timeZone: "America/Chicago" });

    const { rows: rosters } = await db.query(
      "select id, school, mascot, sport, primary_color, roster_at is not null and stats_at is not null and schedule_at is not null as dated from rosters where owner_id = $1 order by school",
      [owner],
    );
    expect(rosters).toEqual([
      { id: teams.falcons, school: "Ashford Glen", mascot: "Falcons", sport: "basketball", primary_color: "#7a1f2b", dated: true },
      { id: teams.comets, school: "Kettle Creek", mascot: "Comets", sport: "basketball", primary_color: "#1d4fa0", dated: true },
    ]);

    const { rows: zeros } = await db.query(
      "select jersey, last_name, starter, season_stats, season_lines, facts, stats_as_of::text as as_of, pronunciations from roster_players where owner_id = $1 and roster_id = $2 and jersey in ('0', '00') order by jersey",
      [owner, teams.falcons],
    );
    const [pruitt, nwachukwu] = data.teams[0].players;
    expect(zeros).toEqual([
      {
        jersey: "0",
        last_name: "Pruitt",
        starter: true,
        season_stats: pruitt.season_stats,
        season_lines: pruitt.season_lines,
        facts: pruitt.facts,
        as_of: "2026-12-01",
        pronunciations: [],
      },
      {
        jersey: "00",
        last_name: "Nwachukwu",
        starter: true,
        season_stats: nwachukwu.season_stats,
        season_lines: nwachukwu.season_lines,
        facts: nwachukwu.facts,
        as_of: "2026-12-01",
        pronunciations: nwachukwu.pronunciations,
      },
    ]);

    expect(await count("select count(*) as n from roster_players where owner_id = $1", owner)).toBe(28);
    expect(await count("select count(*) as n from schedule_games where owner_id = $1", owner)).toBe(
      data.teams[0].schedule.length + data.teams[1].schedule.length,
    );
    expect(await count("select count(*) as n from schedule_games where owner_id = $1 and team_score is not null", owner)).toBe(8);
  });

  it("schedules their game at 7:00 PM in the zone given, and the app lists it", async () => {
    const owner = await newUser("seed-game");
    const { teams, gameId } = await seedPractice(db, owner, data, { timeZone: "America/Chicago" });
    const {
      rows: [game],
    } = await db.query(
      "select status, game_date::text as game_date, starts_at, time_zone, sport, home_roster_id, away_roster_id from called_games where id = $1 and owner_id = $2",
      [gameId, owner],
    );
    expect(game).toEqual({
      status: "draft",
      game_date: "2026-12-11",
      starts_at: new Date("2026-12-12T01:00:00Z"),
      time_zone: "America/Chicago",
      sport: "basketball",
      home_roster_id: teams.falcons,
      away_roster_id: teams.comets,
    });
    const listed = await listGames(owner, db);
    expect(listed.map((row) => row.id)).toEqual([gameId]);
  });

  it("gives Create Game's names list both Carters, with their call rates", async () => {
    const owner = await newUser("seed-names");
    const { teams } = await seedPractice(db, owner, data);
    const falcons = await namesFor(owner, teams.falcons, db);
    const comets = await namesFor(owner, teams.comets, db);
    const carter = (list: typeof falcons) => list?.find((player) => player.last === "Carter");
    expect(carter(falcons)).toMatchObject({ first: "Isaiah", jersey: "11" });
    expect(carter(comets)).toMatchObject({ first: "Darius", jersey: "23" });
    expect(carter(falcons)?.callRate).toBeGreaterThan(0);
  });

  it("replaces the teams when run again, and doesn't add the game twice", async () => {
    const owner = await newUser("seed-again");
    const first = await seedPractice(db, owner, data);
    const second = await seedPractice(db, owner, data);
    expect(second.teams).toEqual(first.teams);
    expect(second.gameId).toBe(first.gameId);
    expect(await count("select count(*) as n from rosters where owner_id = $1", owner)).toBe(2);
    expect(await count("select count(*) as n from roster_players where owner_id = $1", owner)).toBe(28);
    expect(await count("select count(*) as n from called_games where owner_id = $1", owner)).toBe(1);
  });

  it("saves nothing when a step fails", async () => {
    const owner = await newUser("seed-fail");
    const broken = { ...data, matchup: { ...data.matchup, game_date: "not a date" } };
    await expect(seedPractice(db, owner, broken)).rejects.toThrow();
    expect(await count("select count(*) as n from rosters where owner_id = $1", owner)).toBe(0);
  });
});
