import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanReadFiles, planFirstTeam } from "@/lib/firstTeam";
import { saveFirstTeam } from "@/lib/server/firstTeam";
import { listGames, scheduleGame } from "@/lib/server/repo/games";
import { deleteTeam, getTeam, listTeams, updateTeamNotes } from "@/lib/server/repo/teams";

// The Teams tab against a real Postgres: migration 0045's dates for teams that
// already exist, the list each account sees (and only its own), the dates a
// save sets, and Delete, which never reaches another account's team and
// leaves called games' history. A throwaway database is made from every
// migration as the owner and dropped afterwards. Every name is made up.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_teams_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;
let before0045: { owner: string; team: string; bare: string };

async function newUser(label: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved) values ($1, true) returning id", [`${label}-${randomUUID().slice(0, 8)}@example.com`]);
  return id;
}

async function newTeam(owner: string, school: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into rosters (owner_id, school, sport, roster_key) values ($1, $2, 'football', $3) returning id", [
    owner,
    school,
    `${school.toLowerCase()}|football`,
  ]);
  return id;
}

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

beforeAll(async () => {
  admin = new pg.Client({ connectionString: ownerUrl });
  await admin.connect();
  await admin.query(`create database ${name}`);
  const url = new URL(ownerUrl);
  url.pathname = `/${name}`;
  db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  for (const file of FILES) {
    if (file.startsWith("0045_")) {
      // Before 0045: a team with players, stats and a schedule, and one with nothing.
      const owner = await newUser("before");
      const team = await newTeam(owner, "Old School");
      const bare = await newTeam(owner, "Empty School");
      await db.query(
        "insert into roster_players (roster_id, owner_id, sort_order, jersey, last_name, season_lines) values ($1, $2, 0, '1', 'Okafor', '{\"Rushing: YDS 10\"}')",
        [team, owner],
      );
      await db.query("insert into schedule_games (team_id, owner_id, game_date, opponent, site) values ($1, $2, '2026-09-04', 'Harbor Point', 'H')", [
        team,
        owner,
      ]);
      await db.query("update rosters set updated_at = now() - interval '20 days' where id = $1", [team]);
      before0045 = { owner, team, bare };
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

describe("migration 0045", () => {
  it("dates each part a team already has, and leaves the rest empty", async () => {
    const {
      rows: [team],
    } = await db.query("select roster_at, stats_at, schedule_at, updated_at from rosters where id = $1", [before0045.team]);
    expect(team.roster_at).toEqual(team.updated_at);
    expect(team.stats_at).toEqual(team.updated_at);
    expect(team.schedule_at).not.toBeNull();
    const {
      rows: [bare],
    } = await db.query("select roster_at, stats_at, schedule_at from rosters where id = $1", [before0045.bare]);
    expect(bare).toEqual({ roster_at: null, stats_at: null, schedule_at: null });
  });

  it("the list says which parts the team has, and that its roster is 20 days old", async () => {
    const teams = await listTeams(before0045.owner, db);
    const team = teams.find((t) => t.id === before0045.team)!;
    expect(team.roster.has && team.stats.has && team.schedule.has).toBe(true);
    expect(Date.now() - Date.parse(team.roster.at!)).toBeGreaterThan(19 * 24 * 60 * 60 * 1000);
    const bare = teams.find((t) => t.id === before0045.bare)!;
    expect([bare.roster, bare.stats, bare.schedule]).toEqual([
      { has: false, at: null },
      { has: false, at: null },
      { has: false, at: null },
    ]);
  });
});

describe("the Teams list", () => {
  it("shows an account its own teams only, with the games it called with each", async () => {
    const me = await newUser("me");
    const other = await newUser("other");
    const mine = await newTeam(me, "Lakeview");
    await newTeam(other, "Northgate");
    await db.query(
      `insert into called_games (owner_id, home_roster_id, home_school, away_school, sport, status, started_at, ended_at)
       values ($1, $2, 'Lakeview', 'Harbor Point', 'football', 'ended', now(), now()),
              ($1, $2, 'Lakeview', 'Mesa Grande', 'football', 'live', now(), null)`,
      [me, mine],
    );
    const teams = await listTeams(me, db);
    expect(teams.map((t) => t.school)).toEqual(["Lakeview"]);
    expect(teams[0].gamesCalled).toBe(1);
  });

  it("a deleted team's scheduled games keep its name, and the list says beforehand how many there are", async () => {
    const me = await newUser("scheduled");
    const [lakeview, harbor] = [await newTeam(me, "Lakeview"), await newTeam(me, "Harbor Point")];
    const game = await scheduleGame(
      me,
      {
        homeId: lakeview,
        awayId: harbor,
        neutral: false,
        picks: [],
        storylines: null,
        startsAt: new Date(Date.now() + 86_400_000),
        timeZone: "America/Chicago",
      },
      db,
    );
    const counts = async () => Object.fromEntries((await listTeams(me, db)).map((t) => [t.school, t.gamesScheduled]));
    expect(await counts()).toEqual({ Lakeview: 1, "Harbor Point": 1 });
    expect(await deleteTeam(me, harbor, db)).toBe(true);
    const [row] = await listGames(me, db);
    expect(row).toMatchObject({ id: game!.id, home: { id: lakeview, name: "Lakeview" }, away: { id: null, name: "Harbor Point" } });
  });

  it("a saved team has its color and each part dated now", async () => {
    const me = await newUser("saved");
    const files = cleanReadFiles([
      {
        index: 0,
        kinds: ["roster", "stats"],
        team: { school: "Lakeview", mascot: "Lakers", level: "varsity", sport: "Football", sportCode: "football", season: "2026-27", color: "#1d4e89" },
        players: [
          { number: "0", first: "Marcus", last: "Okafor", position: "QB", grade: "Sr.", height: null, weight: null, pronunciation: null, unsure: false },
        ],
        stats: [{ name: "Passing", columns: ["YDS"], rows: [{ number: "0", first: "Marcus", last: "Okafor", values: ["1,412"] }] }],
        schedule: [],
      },
    ]);
    const planned = planFirstTeam({ name: "Lakeview", mascot: "Lakers", sport: "football", season: "2026-27" }, files);
    if (!planned.ok) throw new Error("no plan");
    const saved = await saveFirstTeam(me, planned.plan, inTransaction);
    if (!saved.ok) throw new Error(saved.message ?? "not saved");
    const [team] = await listTeams(me, db);
    expect(team).toMatchObject({ school: "Lakeview", mascot: "Lakers", color: "#1d4e89", schedule: { has: false, at: null } });
    expect(Date.now() - Date.parse(team.roster.at!)).toBeLessThan(60_000);
    expect(Date.now() - Date.parse(team.stats.at!)).toBeLessThan(60_000);
  });
});

describe("Delete", () => {
  it("deletes the owner's team, its players and schedule, and keeps called games' history", async () => {
    const me = await newUser("deleter");
    const team = await newTeam(me, "Harbor Point");
    await db.query("insert into roster_players (roster_id, owner_id, sort_order, last_name) values ($1, $2, 0, 'Harrow')", [team, me]);
    await db.query("insert into schedule_games (team_id, owner_id, game_date, opponent, site) values ($1, $2, '2026-09-04', 'Lakeview', 'A')", [team, me]);
    const {
      rows: [{ id: game }],
    } = await db.query(
      `insert into called_games (owner_id, home_roster_id, home_school, away_school, sport, status, started_at, ended_at)
       values ($1, $2, 'Harbor Point', 'Lakeview', 'football', 'ended', now(), now()) returning id`,
      [me, team],
    );
    expect(await deleteTeam(me, team, db)).toBe(true);
    expect(await listTeams(me, db)).toEqual([]);
    expect((await db.query("select count(*)::int as n from roster_players where roster_id = $1", [team])).rows[0].n).toBe(0);
    expect((await db.query("select count(*)::int as n from schedule_games where team_id = $1", [team])).rows[0].n).toBe(0);
    expect((await db.query("select home_roster_id, home_school from called_games where id = $1", [game])).rows[0]).toEqual({
      home_roster_id: null,
      home_school: "Harbor Point",
    });
    expect(await deleteTeam(me, team, db)).toBe(false);
  });

  it("waits while one of the team's games is live, so its board never loses a side", async () => {
    const me = await newUser("mid-game");
    const team = await newTeam(me, "Harbor Point");
    await db.query(
      "insert into called_games (owner_id, home_roster_id, home_school, away_school, sport, status, started_at) values ($1, $2, 'Harbor Point', 'Lakeview', 'football', 'live', now())",
      [me, team],
    );
    expect((await listTeams(me, db))[0].live).toBe(true);
    expect(await deleteTeam(me, team, db)).toBe("live");
    await db.query("update called_games set status = 'ended', ended_at = now() where owner_id = $1", [me]);
    expect((await listTeams(me, db))[0].live).toBe(false);
    expect(await deleteTeam(me, team, db)).toBe(true);
  });

  it("never reaches another account's team, which reads as not found", async () => {
    const me = await newUser("me2");
    const other = await newUser("other2");
    const theirs = await newTeam(other, "Mesa Grande");
    expect(await deleteTeam(me, theirs, db)).toBe(false);
    expect(await getTeam(me, theirs, db)).toBeNull();
    expect(await getTeam(other, theirs, db)).toMatchObject({ school: "Mesa Grande" });
    expect(await deleteTeam(me, "not-an-id", db)).toBe(false);
  });
});

describe("a team's coach and storylines (0050), and its color", () => {
  it("start empty, save for the owner, and read back on the team", async () => {
    const me = await newUser("notes");
    const team = await newTeam(me, "Larkspur");
    expect(await getTeam(me, team, db)).toMatchObject({ coach: null, storylines: [] });
    expect(await updateTeamNotes(me, team, { coach: "Wendell Prater", storylines: ["Won 9 straight", "First semifinal in school history"] }, db)).toEqual({
      color: null,
      coach: "Wendell Prater",
      storylines: ["Won 9 straight", "First semifinal in school history"],
      cards: [],
    });
    // Only what the patch names changes.
    expect(await updateTeamNotes(me, team, { storylines: [] }, db)).toEqual({ color: null, coach: "Wendell Prater", storylines: [], cards: [] });
    expect(await updateTeamNotes(me, team, { coach: null }, db)).toEqual({ color: null, coach: null, storylines: [], cards: [] });
    expect(await updateTeamNotes(me, team, { color: "#0b6e4f" }, db)).toEqual({ color: "#0b6e4f", coach: null, storylines: [], cards: [] });
    expect(await updateTeamNotes(me, team, { coach: "Ada Finch" }, db)).toMatchObject({ color: "#0b6e4f" });
    expect(await updateTeamNotes(me, team, { color: null }, db)).toMatchObject({ color: null, coach: "Ada Finch" });
  });

  it("never change another account's team, which reads as not found", async () => {
    const me = await newUser("notes-me");
    const other = await newUser("notes-other");
    const theirs = await newTeam(other, "Cedar Falls");
    expect(await updateTeamNotes(me, theirs, { coach: "Nobody" }, db)).toBeNull();
    expect(await getTeam(other, theirs, db)).toMatchObject({ coach: null });
    expect(await updateTeamNotes(me, "not-an-id", { coach: "Nobody" }, db)).toBeNull();
  });

  it("read back with the boxes the team's files had, which can only be removed (Jed, Dec 30)", async () => {
    const me = await newUser("notes-boxes");
    const other = await newUser("notes-boxes-other");
    const team = await newTeam(me, "Harbor State");
    const box = (kind: string, title: string) => ({ kind, title, side: null, lines: ["Scored first in 7 of 9"], table: null });
    await db.query("update rosters set cards = $2 where id = $1", [team, JSON.stringify([box("notes", "Team notes"), box("staff", "Staff")])]);
    const titles = async () => (await getTeam(me, team, db))!.cards.map((card) => card.title);
    expect(await titles()).toEqual(["Team notes", "Staff"]);
    // The list changed since the page was opened: nothing else is lost.
    await updateTeamNotes(me, team, { removeCard: { at: 0, title: "Staff" } }, db);
    expect(await titles()).toEqual(["Team notes", "Staff"]);
    expect(await updateTeamNotes(other, team, { removeCard: { at: 0, title: "Team notes" } }, db)).toBeNull();
    expect((await updateTeamNotes(me, team, { removeCard: { at: 0, title: "Team notes" } }, db))!.cards.map((card) => card.title)).toEqual(["Staff"]);
    expect(await titles()).toEqual(["Staff"]);
  });

  it("are refused past 8 storylines by the database too", async () => {
    const me = await newUser("notes-many");
    const team = await newTeam(me, "Redfield");
    await expect(updateTeamNotes(me, team, { storylines: Array.from({ length: 9 }, (_, i) => `Line ${i}`) }, db)).rejects.toMatchObject({ code: "23514" });
  });
});
