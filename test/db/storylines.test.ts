import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import data from "@/lib/practice/basketball.json";
import { getScheduledGame, saveStartChoices, scheduleGame, startNewGame, updateScheduledGame } from "@/lib/server/repo/games";
import { getLiveGame } from "@/lib/server/repo/live";
import { storylinesFor, storylinesOfTeam } from "@/lib/server/repo/storylines";
import { boardOf, type Storyline, type StorylineSetup } from "@/lib/storylines/types";
import { seedPractice } from "../../scripts/seedPractice.mjs";

// Storylines against a real Postgres (Phase 5, Jed, Dec 4): worked out from
// the practice teams' saved uploads (0051's career and game lines included),
// only for the owner's own teams; the announcer's setup saved with Schedule,
// an edit and Start; and the live screen's pinned ones, with an announcer's
// own storyline following its player across a roster save. A throwaway
// database is made from every migration and dropped afterwards. Every name is
// made up.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_story_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;

async function newUser(label: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved) values ($1, true) returning id", [`${label}-${randomUUID().slice(0, 8)}@example.com`]);
  return id;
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

async function practice(label: string) {
  const owner = await newUser(label);
  const { teams } = await seedPractice(db, owner, data, { timeZone: "America/Chicago" });
  return { owner, home: teams.falcons as string, away: teams.comets as string };
}

const DATE = { date: "2026-12-11", timeZone: "America/Chicago" };

describe("storylinesOfTeam", () => {
  it("gives a team's own page its storylines with no game scheduled, and only to its owner (Jed, Dec 30)", async () => {
    const { owner, home } = await practice("story-team");
    const rows = await storylinesOfTeam(owner, home, db);
    expect(rows.map((row) => row.headline)).toEqual(expect.arrayContaining(["Pruitt is 12 points from 1,000", "Falcons' season high: 83 vs. Stonegate"]));
    // The lines typed on the page aren't said twice, and nothing is about another team.
    expect(rows.some((row) => row.kind === "uploaded" || row.side !== "home")).toBe(false);
    expect(await storylinesOfTeam(await newUser("story-stranger"), home, db)).toEqual([]);
    expect(await storylinesOfTeam(owner, "not-a-team", db)).toEqual([]);
  });
});

describe("storylinesFor", () => {
  it("works them out from the saved uploads, career and game lines included", async () => {
    const { owner, home, away } = await practice("story-read");
    const found = await storylinesFor(owner, home, away, DATE, db);
    const headlines = found!.rows.map((row) => row.headline);
    expect(headlines[0]).toBe("Pruitt is 12 points from 1,000");
    expect(headlines).toContain("Tuipulotu's season high: 24 points vs. Seaview");
    expect(headlines).toContain("Won 9 straight at home");
    const milestone = found!.rows[0];
    expect(milestone.source).toMatch(/^Falcons career stats, uploaded [A-Z][a-z]{2} \d{1,2}$/);
    // About the player as saved now, and the same player across saves.
    const {
      rows: [pruitt],
    } = await db.query("select id from roster_players where roster_id = $1 and last_name = 'Pruitt'", [home]);
    expect(milestone).toMatchObject({ playerId: pruitt.id, who: "pruitt|0" });
    expect(found!.abouts.map((about) => about.label)).toEqual(expect.arrayContaining(["Falcons", "Comets", "Both teams", "Darius Carter #23, Comets"]));
  });

  it("is null for another account's team, the same team twice, or a malformed id", async () => {
    const { home, away } = await practice("story-mine");
    const other = await newUser("story-other");
    expect(await storylinesFor(other, home, away, DATE, db)).toBeNull();
    expect(await storylinesFor(other, home, home, DATE, db)).toBeNull();
    expect(await storylinesFor(other, "not-an-id", away, DATE, db)).toBeNull();
  });
});

const mine = (who: string | null, playerId: string | null): Storyline => ({
  key: "yours:test:0",
  kind: "yours",
  side: "away",
  playerId,
  who,
  about: "Darius Carter, Comets",
  headline: "Carter's father coached here",
  support: "",
  source: "Your note",
});

describe("the setup saved with the game", () => {
  it("Schedule saves it, an edit without one keeps it, an edit with none clears it", async () => {
    const { owner, home, away } = await practice("story-schedule");
    const rows = (await storylinesFor(owner, home, away, DATE, db))!.rows;
    const setup: StorylineSetup = { order: [], pinned: [rows[3].key], hidden: [rows[0].key], edits: {}, added: [] };
    const startsAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    const request = { homeId: home, awayId: away, neutral: false, startsAt, timeZone: "UTC", picks: [] };
    const made = await scheduleGame(owner, { ...request, storylines: setup }, db);
    expect((await getScheduledGame(owner, made!.id, db))?.storylines).toEqual(setup);
    await updateScheduledGame(owner, made!.id, request, db);
    expect((await getScheduledGame(owner, made!.id, db))?.storylines).toEqual(setup);
    await updateScheduledGame(owner, made!.id, { ...request, storylines: null }, db);
    expect((await getScheduledGame(owner, made!.id, db))?.storylines).toBeNull();
  });

  it("Start carries the picks and setup to the live screen, and an announcer's own follows its player", async () => {
    const { owner, home, away } = await practice("story-start");
    const rows = (await storylinesFor(owner, home, away, DATE, db))!.rows;
    const {
      rows: [darius],
    } = await db.query("select id from roster_players where roster_id = $1 and first_name = 'Darius'", [away]);
    const setup: StorylineSetup = {
      order: [],
      pinned: [rows[2].key, "yours:test:0"],
      hidden: [],
      edits: { [rows[2].key]: { headline: "Hargrove's buzzer-beater", support: "" } },
      added: [mine("carter|23", darius.id)],
    };
    const made = await startNewGame(
      owner,
      { homeId: home, awayId: away, neutral: false, timeZone: "America/Chicago", picks: [darius.id], storylines: setup },
      db,
    );
    const game = await getLiveGame(owner, made!.id, db);
    if (!game || game === "ended") throw new Error("expected a live game");
    expect(game.voice.picks).toEqual([darius.id]);
    expect(game.stories.home).toEqual([]);
    expect(game.stories.away.map((story) => story.headline)).toEqual(["Hargrove's buzzer-beater", "Carter's father coached here"]);
    expect(game.stories.away[1].playerId).toBe(darius.id);

    // A roster save renews every player's id: the storyline follows Darius by who he is.
    await seedPractice(db, owner, data, { timeZone: "America/Chicago" });
    const {
      rows: [after],
    } = await db.query("select id from roster_players where roster_id = $1 and first_name = 'Darius'", [away]);
    expect(after.id).not.toBe(darius.id);
    const again = await getLiveGame(owner, made!.id, db);
    if (!again || again === "ended") throw new Error("expected a live game");
    expect(again.stories.away[1].playerId).toBe(after.id);
  });

  it("with no choices, the live screen shows each team's top 12, each once", async () => {
    const { owner, home, away } = await practice("story-default");
    const rows = (await storylinesFor(owner, home, away, { date: new Date().toISOString().slice(0, 10) }, db))!.rows;
    const made = await startNewGame(owner, { homeId: home, awayId: away, neutral: false, timeZone: "UTC" }, db);
    const game = await getLiveGame(owner, made!.id, db);
    if (!game || game === "ended") throw new Error("expected a live game");
    const room = { home: 12, away: 12 };
    const top = rows.filter((row) => room[boardOf(row)]-- > 0).map((row) => row.key);
    expect(top.length).toBeGreaterThan(8);
    expect(game.rail.map((story) => story.key)).toEqual(top);
    expect([...new Set([...game.stories.home, ...game.stories.away].map((story) => story.key))].sort()).toEqual([...top].sort());
  });

  it("another account's game is left as it is", async () => {
    const { owner, home, away } = await practice("story-guard");
    const made = await startNewGame(owner, { homeId: home, awayId: away, neutral: false, timeZone: "UTC" }, db);
    await saveStartChoices(await newUser("story-intruder"), made!.id, "live", { storylines: { order: [], pinned: [], hidden: [], edits: {}, added: [] } }, db);
    const {
      rows: [row],
    } = await db.query("select storyline_setup from called_games where id = $1", [made!.id]);
    expect(row.storyline_setup).toEqual({});
  });
});
