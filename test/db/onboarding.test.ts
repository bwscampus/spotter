import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanAboutYou } from "@/lib/onboarding";
import { saveAboutYou } from "@/lib/server/onboarding";

// Onboarding screen 1 (Dec 2) against a real Postgres: migration 0041's wider
// lists, and saveAboutYou writing only to the account it's given. A throwaway
// database is made from every migration as the owner and dropped afterwards.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_onboard_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;

async function newUser(label: string, userName: string | null = null): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, name) values ($1, $2) returning id", [`${label}-${randomUUID().slice(0, 8)}@example.com`, userName]);
  return id;
}

const row = async (id: string) =>
  (await db.query("select name, sports, other_sports, announcer_roles, onboarded_at from users where id = $1", [id])).rows[0] as {
    name: string | null;
    sports: string[];
    other_sports: string[];
    announcer_roles: string[];
    onboarded_at: Date | null;
  };

const answers = (over: Partial<Record<string, unknown>> = {}) =>
  cleanAboutYou({
    name: "Dana Ruiz",
    sports: ["basketball", "ice_hockey", "soccer", "other"],
    otherSports: "Wrestling, track and field",
    roles: ["public_address", "color"],
    ...over,
  })!;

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

describe("migration 0041", () => {
  it("accepts ice hockey and the new announcer codes", async () => {
    const id = await newUser("codes");
    await db.query("update users set sports = $2, announcer_roles = $3 where id = $1", [
      id,
      ["ice_hockey", "water_polo", "other"],
      ["play_by_play", "color", "public_address"],
    ]);
    expect((await row(id)).sports).toEqual(["ice_hockey", "water_polo", "other"]);
  });

  it("still accepts the old build's announcer codes", async () => {
    const id = await newUser("old");
    await db.query("update users set announcer_roles = $2 where id = $1", [id, ["tv_pbp", "radio_color"]]);
    expect((await row(id)).announcer_roles).toEqual(["tv_pbp", "radio_color"]);
  });

  it("refuses a sport or a kind of announcing it doesn't know", async () => {
    const id = await newUser("bad");
    await expect(db.query("update users set sports = $2 where id = $1", [id, ["curling"]])).rejects.toMatchObject({ code: "23514" });
    await expect(db.query("update users set announcer_roles = $2 where id = $1", [id, ["referee"]])).rejects.toMatchObject({ code: "23514" });
  });
});

describe("saveAboutYou", () => {
  it("saves everything, coming-soon picks and Other included, and marks the screen done", async () => {
    const id = await newUser("all", "From Google");
    expect(await saveAboutYou(id, answers(), false, db)).toBe(true);
    const saved = await row(id);
    expect(saved).toMatchObject({
      name: "Dana Ruiz",
      sports: ["basketball", "ice_hockey", "soccer", "other"],
      other_sports: ["Wrestling", "track and field"],
      announcer_roles: ["public_address", "color"],
    });
    expect(saved.onboarded_at).not.toBeNull();
  });

  it("touches no other account", async () => {
    const mine = await newUser("mine", "Mine");
    const theirs = await newUser("theirs", "Theirs");
    await saveAboutYou(mine, answers(), false, db);
    expect(await row(theirs)).toMatchObject({ name: "Theirs", sports: [], other_sports: [], announcer_roles: [], onboarded_at: null });
  });

  it("keeps the name it has when none is typed (Not now with an empty line)", async () => {
    const id = await newUser("keep", "Pat Lee");
    await saveAboutYou(id, answers({ name: "  ", sports: [], roles: [] }), false, db);
    expect(await row(id)).toMatchObject({ name: "Pat Lee", sports: [] });
    expect((await row(id)).onboarded_at).not.toBeNull();
  });

  it("keeps the first time it was done", async () => {
    const id = await newUser("twice");
    await saveAboutYou(id, answers(), false, db);
    const first = (await row(id)).onboarded_at;
    await saveAboutYou(id, answers({ name: "Later" }), false, db);
    expect((await row(id)).onboarded_at).toEqual(first);
  });

  it("changes only the name for a booth partner", async () => {
    const id = await newUser("partner");
    await db.query("update users set sports = '{football}' where id = $1", [id]);
    await saveAboutYou(id, answers({ name: "Sam Ortiz" }), true, db);
    expect(await row(id)).toMatchObject({ name: "Sam Ortiz", sports: ["football"], announcer_roles: [] });
    expect((await row(id)).onboarded_at).not.toBeNull();
  });

  it("says when there's no such account", async () => {
    expect(await saveAboutYou(randomUUID(), answers(), false, db)).toBe(false);
  });
});
