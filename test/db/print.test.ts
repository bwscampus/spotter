import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { endGame, scheduleGame, startNewGame } from "@/lib/server/repo/games";
import { saveBoardLayout, saveBoardOrder } from "@/lib/server/repo/live";
import { canPrint, getPrintGame } from "@/lib/server/repo/print";

// The Print page's read against a real Postgres (Jed, Dec 6): the owner's own
// game, scheduled or over, with its teams, the board they picked and the date
// line; another account's game, a partner's copy and a malformed id are not
// found. A throwaway database is made from every migration and dropped
// afterwards. Every name is made up.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_print_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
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

describe("getPrintGame", () => {
  it("reads a scheduled game with its teams, the date line in Boxes until they switch, and in the order dragged", async () => {
    const owner = await newUser("print");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const made = await scheduleGame(
      owner,
      { homeId: home.team, awayId: away.team, neutral: false, startsAt: new Date("2026-12-12T01:00:00Z"), timeZone: "America/Chicago", picks: [] },
      db,
    );
    const game = await getPrintGame(owner, made!.id, db);
    expect(game).toMatchObject({
      sport: "basketball",
      matchup: "Linden Grove Mariners at Harbor Point Mariners",
      when: "Friday, December 11, 7:00 PM",
      layout: "boxes",
    });
    expect(game!.home.players.map((p) => p.last)).toEqual(["Smith"]);
    expect(game!.away.players.map((p) => p.last)).toEqual(["Okafor"]);

    expect(await saveBoardLayout(owner, "basketball", "rows", db)).toBe(true);
    expect(await saveBoardOrder(owner, made!.id, "home", { start: ["bench:smith|4"] }, db)).toBe(true);
    expect(await getPrintGame(owner, made!.id, db)).toMatchObject({ layout: "rows", orders: { away: null, home: { start: ["bench:smith|4"] } } });
  });

  it("reads a game that is over, dated by its day", async () => {
    const owner = await newUser("print-ended");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const made = await startNewGame(owner, { homeId: home.team, awayId: away.team, neutral: true, timeZone: "UTC" }, db);
    await endGame(owner, made!.id, null, db);
    const game = await getPrintGame(owner, made!.id, db);
    expect(game!.matchup).toBe("Harbor Point Mariners vs. Linden Grove Mariners");
    expect(game!.when).toMatch(/^[A-Z][a-z]+day, [A-Z][a-z]+ \d{1,2}$/);
  });

  it("is null for another account's game, a partner's copy, a malformed id, or a game whose team is gone", async () => {
    const owner = await newUser("print-scope");
    const home = await newTeam(owner, "Harbor Point", "Smith");
    const away = await newTeam(owner, "Linden Grove", "Okafor");
    const made = await scheduleGame(
      owner,
      { homeId: home.team, awayId: away.team, neutral: false, startsAt: new Date(Date.now() + 86_400_000), timeZone: "UTC", picks: [] },
      db,
    );
    expect(await getPrintGame(await newUser("print-other"), made!.id, db)).toBeNull();
    expect(await getPrintGame(owner, "not-an-id", db)).toBeNull();
    await db.query("update called_games set booth_guest = true where id = $1", [made!.id]);
    expect(await getPrintGame(owner, made!.id, db)).toBeNull();
    await db.query("update called_games set booth_guest = false where id = $1", [made!.id]);
    expect(await getPrintGame(owner, made!.id, db)).not.toBeNull();
    expect(await canPrint(owner, made!.id, db)).toBe(true);
    expect(await canPrint(await newUser("print-other-2"), made!.id, db)).toBe(false);
    await db.query("delete from rosters where id = $1", [away.team]);
    expect(await getPrintGame(owner, made!.id, db)).toBeNull();
    // The recap then shows no Print board.
    expect(await canPrint(owner, made!.id, db)).toBe(false);
  });
});
