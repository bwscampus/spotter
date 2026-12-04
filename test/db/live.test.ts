import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { endGame, listGames, scheduleGame, startNewGame, startScheduledGame } from "@/lib/server/repo/games";
import { getGameMatchup, getLiveGame, saveBoardLayout } from "@/lib/server/repo/live";
import { schedulesFor } from "@/lib/server/repo/schedule";

// Start game and End game against a real Postgres (Phase 5): a scheduled
// game turns live on its day and opens the mic check before it, a game
// started without scheduling gets its own live row (and reopens), End game
// marks it ended, and the live screen reads only the owner's game. A
// throwaway database is made from every migration and dropped afterwards.
// Every name is made up.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_live_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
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

const DAY = 24 * 60 * 60 * 1000;

async function scheduled(owner: string, home: string, away: string, startsAt: Date) {
  const made = await scheduleGame(owner, { homeId: home, awayId: away, neutral: false, startsAt, timeZone: "UTC", picks: [] }, db);
  return made!.id;
}

describe("startScheduledGame", () => {
  it("opens the mic check before game day and changes nothing", async () => {
    const owner = await newUser("early");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const id = await scheduled(owner, home.team, away.team, new Date(Date.now() + 3 * DAY));
    expect(await startScheduledGame(owner, id, new Date(), db)).toEqual({ outcome: "mic_check", id });
    const { rows } = await db.query("select status, started_at from called_games where id = $1", [id]);
    expect(rows[0]).toEqual({ status: "draft", started_at: null });
  });

  it("turns the game live on its day, copying the schools and sport, and reopens it after", async () => {
    const owner = await newUser("today");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const id = await scheduled(owner, home.team, away.team, new Date(Date.now() + 60_000));
    expect(await startScheduledGame(owner, id, new Date(), db)).toEqual({ outcome: "live", id });
    const { rows } = await db.query("select status, home_school, away_school, sport, started_at is not null as started from called_games where id = $1", [id]);
    expect(rows[0]).toEqual({ status: "live", home_school: "Harbor Point", away_school: "Linden Grove", sport: "basketball", started: true });
    expect(await startScheduledGame(owner, id, new Date(), db)).toEqual({ outcome: "live", id });
  });

  it("is null for another account's game or a malformed id, and says when a team is gone", async () => {
    const owner = await newUser("scope");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const id = await scheduled(owner, home.team, away.team, new Date(Date.now() + 60_000));
    expect(await startScheduledGame(await newUser("scope-other"), id, new Date(), db)).toBeNull();
    expect(await startScheduledGame(owner, "not-an-id", new Date(), db)).toBeNull();
    await db.query("delete from rosters where id = $1", [away.team]);
    expect(await startScheduledGame(owner, id, new Date(), db)).toEqual({ outcome: "team_gone", id });
  });
});

describe("startNewGame", () => {
  it("makes a live game for the owner's two teams, and reopens it when pressed again", async () => {
    const owner = await newUser("new");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const request = { homeId: home.team, awayId: away.team, neutral: true, timeZone: "America/Chicago" };
    const made = await startNewGame(owner, request, db);
    expect(made).not.toBeNull();
    expect(await startNewGame(owner, request, db)).toEqual(made);
    const { rows } = await db.query("select status, neutral_site, game_date is not null as dated from called_games where id = $1", [made!.id]);
    expect(rows[0]).toEqual({ status: "live", neutral_site: true, dated: true });
  });

  it("is null for another account's team or the same team twice", async () => {
    const owner = await newUser("new-scope");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const theirs = await newTeam(await newUser("new-other"), "Linden Grove", "Okafor");
    expect(await startNewGame(owner, { homeId: home.team, awayId: theirs.team, neutral: false, timeZone: "UTC" }, db)).toBeNull();
    expect(await startNewGame(owner, { homeId: home.team, awayId: home.team, neutral: false, timeZone: "UTC" }, db)).toBeNull();
  });

  it("is null for two teams of different sports", async () => {
    const owner = await newUser("new-sports");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    await db.query("update rosters set sport = 'football' where id = $1", [away.team]);
    expect(await startNewGame(owner, { homeId: home.team, awayId: away.team, neutral: false, timeZone: "UTC" }, db)).toBeNull();
  });
});

describe("endGame", () => {
  it("ends a live game once, keeps saying yes, and lists it as completed", async () => {
    const owner = await newUser("end");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const made = await startNewGame(owner, { homeId: home.team, awayId: away.team, neutral: false, timeZone: "UTC" }, db);
    expect(await endGame(await newUser("end-other"), made!.id, db)).toBe(false);
    expect(await endGame(owner, made!.id, db)).toBe(true);
    expect(await endGame(owner, made!.id, db)).toBe(true);
    expect((await listGames(owner, db)).find((g) => g.id === made!.id)?.kind).toBe("completed");
    expect(await getLiveGame(owner, made!.id, db)).toBe("ended");
    expect(await getGameMatchup(owner, made!.id, db)).toEqual({ home: "Harbor Point Mariners", away: "Linden Grove Mariners", neutral: false, status: "ended" });
  });

  it("won't end a game that never started", async () => {
    const owner = await newUser("end-draft");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const id = await scheduled(owner, home.team, away.team, new Date(Date.now() + 3 * DAY));
    expect(await endGame(owner, id, db)).toBe(false);
  });
});

describe("getLiveGame", () => {
  it("reads both teams, their players, notes and schedules, and the board this sport opens with", async () => {
    const owner = await newUser("live");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    await db.query("update rosters set storylines = $2, coach = 'Dana Whitfield', primary_color = '#7a1f2b' where id = $1", [home.team, ["Nine straight home wins"]]);
    await db.query(
      "insert into schedule_games (team_id, owner_id, game_date, opponent, site, team_score, opponent_score) values ($1, $2, '2026-11-20', 'Pine Hollow', 'A', 70, 60)",
      [home.team, owner],
    );
    const made = await startNewGame(owner, { homeId: home.team, awayId: away.team, neutral: false, timeZone: "UTC" }, db);
    const game = await getLiveGame(owner, made!.id, db);
    if (!game || game === "ended") throw new Error("expected a live game");
    expect(game).toMatchObject({ sport: "basketball", layout: null, neutral: false });
    expect(game.home).toMatchObject({ school: "Harbor Point", coach: "Dana Whitfield", storylines: ["Nine straight home wins"], record: "1-0", color: "#7a1f2b" });
    expect(game.home.players).toEqual([expect.objectContaining({ id: home.player, last: "Smith", lead: [{ label: "FGA", value: "120" }, { label: "REB", value: "60" }] })]);
    expect(game.away).toMatchObject({ school: "Linden Grove", storylines: [], coach: null, record: null });

    expect(await saveBoardLayout(owner, "basketball", "b", db)).toBe(true);
    expect(await saveBoardLayout(owner, "basketball", "z", db)).toBe(false);
    expect(await getLiveGame(owner, made!.id, db)).toMatchObject({ layout: "b" });
    expect(await getLiveGame(await newUser("live-other"), made!.id, db)).toBeNull();
    expect(await getLiveGame(owner, "not-an-id", db)).toBeNull();
  });

  it("reads schedules only for the owner's teams", async () => {
    const owner = await newUser("sched");
    const mine = await newTeam(owner, "Harbor Point", "Smith");
    const theirs = await newTeam(await newUser("sched-other"), "Linden Grove", "Okafor");
    await db.query("insert into schedule_games (team_id, owner_id, game_date, opponent, site) select id, owner_id, '2026-12-01', 'Briar Point', 'H' from rosters where id = any($1::uuid[])", [
      [mine.team, theirs.team],
    ]);
    const map = await schedulesFor(owner, [mine.team, theirs.team, "bad"], db);
    expect(map.get(mine.team)).toHaveLength(1);
    expect(map.get(theirs.team)).toEqual([]);
  });
});
