import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanReadFiles } from "@/lib/firstTeam";
import { addPlayer, deletePlayer, listPlayers, updatePlayer } from "@/lib/server/repo/players";
import { lookAtRoster, updateTeamFromFiles } from "@/lib/server/teamUpdate";

// The team page against a real Postgres: one-cell edits, adds and deletes
// reach only the owner's own players and date the team; an upload as a new
// roster keeps what was added by hand and removes the rest; an add-on adds.
// A throwaway database is made from every migration and dropped afterwards.
// Every name is made up.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_players_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;

async function newUser(label: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved) values ($1, true) returning id", [`${label}-${randomUUID().slice(0, 8)}@example.com`]);
  return id;
}

/** A team with Marcus Okafor (pronunciation and a storyline) and Owen Harrow. */
async function newTeam(owner: string): Promise<{ team: string; okafor: string; harrow: string }> {
  const {
    rows: [{ id: team }],
  } = await db.query(
    "insert into rosters (owner_id, school, mascot, sport, season, roster_key, updated_at) values ($1, 'Lakeview', 'Lakers', 'football', '2026-27', $2, now() - interval '20 days') returning id",
    [owner, `lakeview-${randomUUID().slice(0, 6)}|football`],
  );
  const insert = (order: number, jersey: string, first: string, last: string, pron: string[], facts: string[]) =>
    db.query(
      "insert into roster_players (roster_id, owner_id, sort_order, jersey, first_name, last_name, pronunciations, facts) values ($1, $2, $3, $4, $5, $6, $7, $8) returning id",
      [team, owner, order, jersey, first, last, pron, facts],
    );
  const okafor = (await insert(0, "0", "Marcus", "Okafor", ["oh-KAH-for"], ["Three-year starter"])).rows[0].id;
  const harrow = (await insert(1, "7", "Owen", "Harrow", [], [])).rows[0].id;
  return { team, okafor, harrow };
}

const inTransaction = async <T>(fn: (client: pg.Client) => Promise<T>): Promise<T> => {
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

describe("the team page's edits", () => {
  it("edits a cell, keeps the old storyline column in step, and dates the team", async () => {
    const me = await newUser("edit");
    const { team, okafor } = await newTeam(me);
    expect(await updatePlayer(me, team, okafor, { pronunciation: "oh-KAH-fer", storylines: ["Committed to Bayside"], stats: ["Passing: YDS 1,412"] }, db)).toBe(
      true,
    );
    const {
      rows: [row],
    } = await db.query("select pronunciations, facts, storyline, season_lines from roster_players where id = $1", [okafor]);
    expect(row).toEqual({
      pronunciations: ["oh-KAH-fer"],
      facts: ["Committed to Bayside"],
      storyline: "Committed to Bayside",
      season_lines: ["Passing: YDS 1,412"],
    });
    const {
      rows: [dates],
    } = await db.query("select updated_at > now() - interval '1 minute' as fresh, stats_at is not null as stats, roster_at from rosters where id = $1", [team]);
    expect(dates).toMatchObject({ fresh: true, stats: true, roster_at: null });
    expect((await listPlayers(me, team, db)).map((p) => [p.jersey, p.pronunciation])).toEqual([
      ["0", "oh-KAH-fer"],
      ["7", null],
    ]);
  });

  it("deletes a player and puts them back with the same id and place", async () => {
    const me = await newUser("delete");
    const { team, okafor } = await newTeam(me);
    const [first] = await listPlayers(me, team, db);
    expect(await deletePlayer(me, team, okafor, db)).toBe(true);
    expect((await listPlayers(me, team, db)).map((p) => p.last)).toEqual(["Harrow"]);
    const back = await addPlayer(me, team, first, okafor, db);
    expect(back).toMatchObject({ id: okafor, last: "Okafor", pronunciation: "oh-KAH-for", storylines: ["Three-year starter"] });
    expect((await listPlayers(me, team, db)).map((p) => p.last)).toEqual(["Okafor", "Harrow"]);
    const added = await addPlayer(
      me,
      team,
      { ...first, jersey: "44", first: "Theo", last: "Marchand", pronunciation: null, storylines: [], sortOrder: undefined },
      undefined,
      db,
    );
    expect(added?.sortOrder).toBe(2);
  });

  it("deleting a player never makes old stats look new; deleting the last stats clears the date", async () => {
    const me = await newUser("stats-date");
    const { team, okafor, harrow } = await newTeam(me);
    await db.query("update roster_players set season_lines = '{\"Passing: YDS 1,412\"}' where id = $1", [okafor]);
    await db.query("update rosters set stats_at = now() - interval '20 days' where id = $1", [team]);
    await deletePlayer(me, team, harrow, db);
    const old = (await db.query("select stats_at < now() - interval '19 days' as old from rosters where id = $1", [team])).rows[0].old;
    expect(old).toBe(true);
    await deletePlayer(me, team, okafor, db);
    expect((await db.query("select stats_at from rosters where id = $1", [team])).rows[0].stats_at).toBeNull();
  });

  it("never reaches another account's team or player", async () => {
    const me = await newUser("me");
    const other = await newUser("other");
    const theirs = await newTeam(other);
    expect(await updatePlayer(me, theirs.team, theirs.okafor, { grade: "Sr." }, db)).toBe(false);
    expect(await deletePlayer(me, theirs.team, theirs.okafor, db)).toBe(false);
    expect(await listPlayers(me, theirs.team, db)).toEqual([]);
    expect(
      await addPlayer(
        me,
        theirs.team,
        { jersey: null, first: null, last: "X", position: null, grade: null, height: null, weight: null, pronunciation: null, stats: [], storylines: [] },
        undefined,
        db,
      ),
    ).toBeNull();
    // My own team, but their player.
    const mine = await newTeam(me);
    expect(await updatePlayer(me, mine.team, theirs.okafor, { grade: "Sr." }, db)).toBe(false);
    expect((await db.query("select grade from roster_players where id = $1", [theirs.okafor])).rows[0].grade).toBeNull();
  });
});

describe("an upload on the team page", () => {
  const rosterFile = (players: { number: string; first: string; last: string }[]) =>
    cleanReadFiles([
      {
        index: 0,
        kinds: ["roster", "schedule"],
        team: { school: "Lakeview", mascot: "Lakers", level: "varsity", sport: "Football", sportCode: "football", season: "2026-27", color: null },
        players: players.map((p) => ({ ...p, position: "WR", grade: "Jr.", height: null, weight: null, pronunciation: null, unsure: false })),
        stats: [],
        schedule: [{ date: "2026-09-04", opponent: "Harbor Point", score: null, site: "home", league: true }],
      },
    ]);

  it("as a new roster keeps a returning player's pronunciation and storyline, removes the rest, and saves the schedule", async () => {
    const me = await newUser("replace");
    const { team } = await newTeam(me);
    const result = await updateTeamFromFiles(
      me,
      team,
      rosterFile([
        { number: "0", first: "Marcus", last: "Okafor" },
        { number: "22", first: "Isaiah", last: "Ferreira" },
      ]),
      "replace",
      inTransaction,
    );
    if (!result.ok) throw new Error(result.code);
    expect(result.players.map((p) => [p.last, p.pronunciation, p.storylines])).toEqual([
      ["Okafor", "oh-KAH-for", ["Three-year starter"]],
      ["Ferreira", null, []],
    ]);
    expect(result.notes).toContain("Not in the new roster, so taken off: #7 Owen Harrow.");
    const {
      rows: [dates],
    } = await db.query(
      "select roster_at is not null as roster, schedule_at is not null as schedule, (select count(*)::int from schedule_games where team_id = $1) as games from rosters where id = $1",
      [team],
    );
    expect(dates).toEqual({ roster: true, schedule: true, games: 1 });
  });

  it("says who a new roster would take off without saving anything, and only for the team's own account", async () => {
    const me = await newUser("look");
    const { team } = await newTeam(me);
    const files = rosterFile([{ number: "0", first: "Marcus", last: "Okafor" }]);
    const look = await lookAtRoster(me, team, files, inTransaction);
    expect(look.ok && look.changes.removed).toEqual(["#7 Owen Harrow"]);
    expect((await listPlayers(me, team, db)).map((p) => p.last)).toEqual(["Okafor", "Harrow"]);
    expect(await lookAtRoster(await newUser("look2"), team, files, inTransaction)).toMatchObject({ ok: false, code: "not_found" });
  });

  it("as an add-on keeps everyone and adds the new players", async () => {
    const me = await newUser("add");
    const { team } = await newTeam(me);
    const result = await updateTeamFromFiles(me, team, rosterFile([{ number: "44", first: "Theo", last: "Marchand" }]), "add", inTransaction);
    if (!result.ok) throw new Error(result.code);
    expect(result.players.map((p) => p.last)).toEqual(["Okafor", "Harrow", "Marchand"]);
    expect(result.players[0].pronunciation).toBe("oh-KAH-for");
  });

  it("keeps a board's hometown, notes and team boxes, and a plain roster after it never wipes them (0062)", async () => {
    const me = await newUser("board");
    const { team } = await newTeam(me);
    const extra = { tag: "Captain", notes: ["Back from injury"], lines: [], from: null };
    const [file] = rosterFile([
      { number: "0", first: "Marcus", last: "Okafor" },
      { number: "7", first: "Owen", last: "Harrow" },
    ]);
    file.answer.extras = [{ number: "0", first: "Marcus", last: "Okafor", hometown: "Fresno, Calif.", bats: "L", throws: "R", extra }];
    file.answer.cards = [{ kind: "coach", title: "Head coach", side: null, lines: ["6th year"], table: null }];
    const read = async () => ({
      players: (await db.query("select last_name, hometown, bats, throws, extra from roster_players where roster_id = $1 order by sort_order", [team])).rows,
      cards: (await db.query("select cards from rosters where id = $1", [team])).rows[0].cards,
    });
    const kept = {
      players: [
        { last_name: "Okafor", hometown: "Fresno, Calif.", bats: "L", throws: "R", extra },
        { last_name: "Harrow", hometown: null, bats: null, throws: null, extra: null },
      ],
      cards: file.answer.cards,
    };
    expect((await updateTeamFromFiles(me, team, [file], "replace", inTransaction)).ok).toBe(true);
    expect(await read()).toEqual(kept);
    const again = rosterFile([
      { number: "0", first: "Marcus", last: "Okafor" },
      { number: "7", first: "Owen", last: "Harrow" },
    ]);
    expect((await updateTeamFromFiles(me, team, again, "replace", inTransaction)).ok).toBe(true);
    expect(await read()).toEqual(kept);
  });

  it("another account's team is not found, and nothing is written", async () => {
    const me = await newUser("me3");
    const other = await newUser("other3");
    const theirs = await newTeam(other);
    expect(await updateTeamFromFiles(me, theirs.team, rosterFile([{ number: "1", first: "A", last: "B" }]), "replace", inTransaction)).toMatchObject({
      ok: false,
      code: "not_found",
    });
    expect((await listPlayers(other, theirs.team, db)).map((p) => p.last)).toEqual(["Okafor", "Harrow"]);
  });
});
