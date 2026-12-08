import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteGame, getScheduledGame, listGames, namesFor, scheduleGame, setReminders, updateScheduledGame } from "@/lib/server/repo/games";

// Create Game against a real Postgres (0046): Schedule saves a draft with its
// start time, zone, neutral mark and picks, only for the owner's own two
// teams, and keeps only picks that are players of those teams. The names list
// reads only the owner's team. A throwaway database is made from every
// migration and dropped afterwards. Every name is made up.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_games_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;

async function newUser(label: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved) values ($1, true) returning id", [`${label}-${randomUUID().slice(0, 8)}@example.com`]);
  return id;
}

/** A basketball team with one player, who has a stat line. */
async function newTeam(owner: string, school: string, last: string): Promise<{ team: string; player: string }> {
  const {
    rows: [{ id: team }],
  } = await db.query(
    "insert into rosters (owner_id, school, mascot, sport, season, roster_key) values ($1, $2, 'Mariners', 'basketball', '2026-27', $3) returning id",
    [owner, school, `${school.toLowerCase()}-${randomUUID().slice(0, 6)}|basketball`],
  );
  const {
    rows: [{ id: player }],
  } = await db.query(
    "insert into roster_players (roster_id, owner_id, sort_order, jersey, first_name, last_name, season_lines) values ($1, $2, 0, '4', 'Jeremiah', $3, $4) returning id",
    [team, owner, last, ["GP 10, FGA 120, REB 60"]],
  );
  return { team, player };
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

describe("namesFor", () => {
  it("reads the owner's team with each player's call rate and first stat line", async () => {
    const owner = await newUser("names");
    const { team, player } = await newTeam(owner, "Harbor Point", "Smith");
    expect(await namesFor(owner, team, db)).toEqual([
      { id: player, jersey: "4", first: "Jeremiah", last: "Smith", callRate: 18, statLine: "GP 10, FGA 120, REB 60" },
    ]);
  });

  it("is null for another account's team or a malformed id", async () => {
    const owner = await newUser("names-owner");
    const other = await newUser("names-other");
    const { team } = await newTeam(owner, "Linden Grove", "Reyes");
    expect(await namesFor(other, team, db)).toBeNull();
    expect(await namesFor(owner, "not-an-id", db)).toBeNull();
  });
});

describe("scheduleGame", () => {
  const startsAt = new Date("2026-12-05T01:00:00Z");

  it("saves a draft dated where the announcer is, with the zone, neutral mark and picks", async () => {
    const owner = await newUser("schedule");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Smith");
    const saved = await scheduleGame(
      owner,
      { homeId: home.team, awayId: away.team, neutral: true, startsAt, timeZone: "America/Chicago", picks: [away.player] },
      db,
    );
    expect(saved).not.toBeNull();
    const {
      rows: [row],
    } = await db.query(
      "select status, game_date::text, sport, home_roster_id, away_roster_id, starts_at, time_zone, neutral_site, name_picks from called_games where id = $1",
      [saved!.id],
    );
    expect(row).toEqual({
      status: "draft",
      // 7:00 PM on Dec 4 in Chicago is 01:00 on Dec 5 in UTC: the date is Chicago's.
      game_date: "2026-12-04",
      sport: "basketball",
      home_roster_id: home.team,
      away_roster_id: away.team,
      starts_at: startsAt,
      time_zone: "America/Chicago",
      neutral_site: true,
      name_picks: [away.player],
    });
  });

  it("keeps only picks that are players of the game's two teams", async () => {
    const owner = await newUser("picks");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Smith");
    const elsewhere = await newTeam(owner, "St. Brendan", "Smith");
    const otherAccount = await newTeam(await newUser("picks-other"), "Northgate", "Smith");
    const saved = await scheduleGame(
      owner,
      {
        homeId: home.team,
        awayId: away.team,
        neutral: false,
        startsAt,
        timeZone: "America/Chicago",
        picks: [home.player, elsewhere.player, otherAccount.player, randomUUID()],
      },
      db,
    );
    const {
      rows: [row],
    } = await db.query("select name_picks from called_games where id = $1", [saved!.id]);
    expect(row.name_picks).toEqual([home.player]);
  });

  it("saves nothing when a team is another account's", async () => {
    const owner = await newUser("cross");
    const mine = await newTeam(owner, "Harbor Point", "Smith");
    const theirs = await newTeam(await newUser("cross-other"), "Linden Grove", "Reyes");
    const before = (await db.query("select count(*)::int as n from called_games")).rows[0].n;
    expect(
      await scheduleGame(owner, { homeId: mine.team, awayId: theirs.team, neutral: false, startsAt, timeZone: "America/Chicago", picks: [] }, db),
    ).toBeNull();
    expect((await db.query("select count(*)::int as n from called_games")).rows[0].n).toBe(before);
  });

  it("refuses a start time without its zone", async () => {
    const owner = await newUser("zone");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    await expect(
      db.query("insert into called_games (owner_id, status, game_date, home_roster_id, starts_at) values ($1, 'draft', current_date, $2, now())", [
        owner,
        home.team,
      ]),
    ).rejects.toMatchObject({ code: "23514" });
  });
});

describe("the Games tab", () => {
  const startsAt = new Date("2026-12-05T01:00:00Z");
  const schedule = async (owner: string, homeId: string, awayId: string) =>
    (await scheduleGame(owner, { homeId, awayId, neutral: false, startsAt, timeZone: "America/Chicago", picks: [] }, db))!.id;

  it("lists scheduled and completed games with names, partner and score, and not a partner's copy or a plain draft", async () => {
    const owner = await newUser("list");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Reyes");
    const scheduled = await schedule(owner, home.team, away.team);
    const {
      rows: [{ id: ended }],
    } = await db.query(
      `insert into called_games (owner_id, status, started_at, ended_at, game_date, home_school, away_school, home_score, away_score)
       values ($1, 'ended', now() - interval '2 days', now() - interval '2 days', current_date - 2, 'Mesa Grande Coyotes', 'Harbor Point Mariners', 58, 51)
       returning id`,
      [owner],
    );
    // A draft with no start time (the old build's) and a booth partner's own copy aren't listed.
    await db.query("insert into called_games (owner_id, status, started_at, game_date) values ($1, 'draft', null, current_date + 1)", [owner]);
    await db.query(
      "insert into called_games (owner_id, status, started_at, game_date, home_school, away_school, booth_guest) values ($1, 'live', now(), current_date, 'A', 'B', true)",
      [owner],
    );

    const games = await listGames(owner, db);
    expect(games.map((g) => [g.id, g.kind]).sort()).toEqual(
      [
        [ended, "completed"],
        [scheduled, "scheduled"],
      ].sort(),
    );
    const s = games.find((g) => g.id === scheduled)!;
    expect(s).toMatchObject({
      startsAt: startsAt.toISOString(),
      home: { id: home.team, name: "Harbor Point Mariners" },
      partner: false,
      reminders: true,
      finalScore: null,
    });
    const c = games.find((g) => g.id === ended)!;
    expect(c).toMatchObject({ home: { id: null, name: "Mesa Grande Coyotes" }, finalScore: "51-58" });
    expect(await listGames(await newUser("list-other"), db)).toEqual([]);
  });

  it("flips reminders and deletes only the owner's own game", async () => {
    const owner = await newUser("delete");
    const other = await newUser("delete-other");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Reyes");
    const id = await schedule(owner, home.team, away.team);

    expect(await setReminders(other, id, false, db)).toBe(false);
    expect(await setReminders(owner, id, false, db)).toBe(true);
    expect((await listGames(owner, db))[0].reminders).toBe(false);

    expect(await deleteGame(other, id, db)).toBe(false);
    expect(await deleteGame(owner, "not-an-id", db)).toBe(false);
    expect(await deleteGame(owner, id, db)).toBe(true);
    expect(await listGames(owner, db)).toEqual([]);
  });

  it("reads a scheduled game back and changes it, only for its owner", async () => {
    const owner = await newUser("edit");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Smith");
    const id = await schedule(owner, home.team, away.team);

    expect(await getScheduledGame(await newUser("edit-other"), id, db)).toBeNull();
    expect(await getScheduledGame(owner, id, db)).toEqual({
      id,
      homeId: home.team,
      awayId: away.team,
      neutral: false,
      startsAt: startsAt.toISOString(),
      picks: [],
      // No storyline choices yet: the defaults (Phase 5).
      storylines: null,
    });

    const later = new Date("2026-12-06T02:30:00Z");
    const change = { homeId: away.team, awayId: home.team, neutral: true, startsAt: later, timeZone: "America/Chicago", picks: [home.player] };
    expect(await updateScheduledGame(await newUser("edit-intruder"), id, change, db)).toBeNull();
    expect(await updateScheduledGame(owner, id, change, db)).toEqual({ id });
    expect(await getScheduledGame(owner, id, db)).toEqual({
      id,
      homeId: away.team,
      awayId: home.team,
      neutral: true,
      startsAt: later.toISOString(),
      picks: [home.player],
      storylines: null,
    });
  });

  it("refuses half a final score", async () => {
    const owner = await newUser("score");
    await expect(
      db.query(
        "insert into called_games (owner_id, status, started_at, ended_at, game_date, home_school, away_school, home_score) values ($1, 'ended', now(), now(), current_date, 'A', 'B', 3)",
        [owner],
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });
});
