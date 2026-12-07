import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { BoardTemplate } from "@/lib/live/template";
import { finishPractice, welcomeStepOf } from "@/lib/server/onboarding";
import { getTemplate, saveTemplate } from "@/lib/server/repo/templates";

// Migration 0056 against a real Postgres (Jed, Dec 6): your own board, one per
// account, owner first; and the practice step, which accounts that already
// have a first roster never see. A throwaway database is made from every
// migration and dropped afterwards; two accounts are made just before 0056.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_myboard_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;
let before0056: { withTeam: string; fresh: string };

const LOOK: BoardTemplate = {
  sport: "basketball",
  stats: ["PPG", "RPG"],
  columns: 3,
  order: "number",
  units: false,
  notes: "small",
  lines: "heavy",
  corners: "square",
  type: "condensed",
  density: "tight",
};

async function newUser(label: string): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved) values ($1, true) returning id", [`${label}-${randomUUID().slice(0, 8)}@example.com`]);
  return id;
}

const layouts = async (id: string) =>
  (await db.query<{ board_layouts: Record<string, string> }>("select board_layouts from users where id = $1", [id])).rows[0].board_layouts;

beforeAll(async () => {
  admin = new pg.Client({ connectionString: ownerUrl });
  await admin.connect();
  await admin.query(`create database ${name}`);
  const url = new URL(ownerUrl);
  url.pathname = `/${name}`;
  db = new pg.Client({ connectionString: url.toString() });
  await db.connect();
  for (const file of FILES) {
    if (file.startsWith("0056_")) {
      before0056 = { withTeam: await newUser("has-team"), fresh: await newUser("no-team") };
      await db.query("update users set onboarded_at = now(), how_heard_at = now(), first_roster_at = '2026-11-30T12:00:00Z' where id = $1", [
        before0056.withTeam,
      ]);
      await db.query("update users set onboarded_at = now(), how_heard_at = now() where id = $1", [before0056.fresh]);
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

describe("the practice step (0056)", () => {
  it("is done already for accounts that had a first roster, and due for the others", async () => {
    expect(await welcomeStepOf(before0056.withTeam, db)).toBeNull();
    expect(await welcomeStepOf(before0056.fresh, db)).toBe("practice");
  });

  it("comes after how-heard and before the roster", async () => {
    const id = await newUser("order");
    expect(await welcomeStepOf(id, db)).toBe("about");
    await db.query("update users set onboarded_at = now() where id = $1", [id]);
    expect(await welcomeStepOf(id, db)).toBe("how-heard");
    await db.query("update users set how_heard_at = now() where id = $1", [id]);
    expect(await welcomeStepOf(id, db)).toBe("practice");
    expect(await finishPractice(id, db)).toBe(true);
    expect(await welcomeStepOf(id, db)).toBe("roster");
    await db.query("update users set first_roster_at = now() where id = $1", [id]);
    expect(await welcomeStepOf(id, db)).toBeNull();
  });

  it("is never shown to an account past its first roster (a booth partner)", async () => {
    const id = await newUser("partner");
    await db.query("update users set onboarded_at = now(), how_heard_at = now(), first_roster_at = now() where id = $1", [id]);
    expect(await welcomeStepOf(id, db)).toBeNull();
  });

  it("keeps the first time it was done, and touches no other account", async () => {
    const [a, b] = [await newUser("a"), await newUser("b")];
    await finishPractice(a, db);
    const first = (await db.query("select practice_at from users where id = $1", [a])).rows[0].practice_at;
    await finishPractice(a, db);
    expect((await db.query("select practice_at from users where id = $1", [a])).rows[0].practice_at).toEqual(first);
    expect((await db.query("select practice_at from users where id = $1", [b])).rows[0].practice_at).toBeNull();
    expect(await finishPractice(randomUUID(), db)).toBe(false);
  });
});

describe("your own board (0056)", () => {
  it("saves one board, makes it the board its sport opens with, and reads it back", async () => {
    const id = await newUser("board");
    await db.query(`update users set board_layouts = '{"football":"b"}' where id = $1`, [id]);
    expect(await getTemplate(id, db)).toBeNull();
    expect(await saveTemplate(id, LOOK, db)).toEqual(LOOK);
    expect(await getTemplate(id, db)).toEqual(LOOK);
    expect(await layouts(id)).toEqual({ football: "b", basketball: "mine" });
  });

  it("replaces the one before: still one per account", async () => {
    const id = await newUser("replace");
    await saveTemplate(id, LOOK, db);
    const football = { ...LOOK, sport: "football", units: true };
    expect(await saveTemplate(id, football, db)).toEqual(football);
    expect(await getTemplate(id, db)).toEqual(football);
    expect((await db.query("select count(*)::int as n from board_templates where owner_id = $1", [id])).rows[0].n).toBe(1);
  });

  it("refuses a template that isn't one, and saves nothing", async () => {
    const id = await newUser("bad");
    expect(await saveTemplate(id, { ...LOOK, lines: "dotted" }, db)).toBeNull();
    expect(await saveTemplate(id, "a board", db)).toBeNull();
    expect(await getTemplate(id, db)).toBeNull();
  });

  it("is only ever the owner's", async () => {
    const [a, b] = [await newUser("owner"), await newUser("other")];
    await saveTemplate(a, LOOK, db);
    expect(await getTemplate(b, db)).toBeNull();
    expect(await layouts(b)).toEqual({});
    // No such account: the database refuses it (the action catches it and says it didn't save).
    await expect(saveTemplate(randomUUID(), LOOK, db)).rejects.toMatchObject({ code: "23503" });
  });

  it("goes with the account", async () => {
    const id = await newUser("deleted");
    await saveTemplate(id, LOOK, db);
    await db.query("delete from users where id = $1", [id]);
    expect((await db.query("select count(*)::int as n from board_templates where owner_id = $1", [id])).rows[0].n).toBe(0);
  });

  it("the database refuses a spec that isn't a map, and a second board", async () => {
    const id = await newUser("checks");
    await expect(db.query(`insert into board_templates (owner_id, sport, spec) values ($1, 'basketball', '[1]')`, [id])).rejects.toMatchObject({
      code: "23514",
    });
    await db.query(`insert into board_templates (owner_id, sport, spec) values ($1, 'basketball', '{}')`, [id]);
    await expect(db.query(`insert into board_templates (owner_id, sport, spec) values ($1, 'football', '{}')`, [id])).rejects.toMatchObject({ code: "23505" });
  });
});
