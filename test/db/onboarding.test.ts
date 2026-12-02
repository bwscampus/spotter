import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanAboutYou, cleanHowHeard } from "@/lib/onboarding";
import { saveAboutYou, saveHowHeard } from "@/lib/server/onboarding";

// Onboarding screens 1 and 2 (Dec 2) against a real Postgres: migration 0041's
// wider lists, 0042's how-heard columns and the accounts it marks as past
// screen 2, and the saves writing only to the account they're given. A
// throwaway database is made from every migration as the owner and dropped
// afterwards; two accounts are made just before 0042 runs.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_onboard_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
const CONTINUE = { nameOnly: false, skipRest: false };
const NOT_NOW = { nameOnly: false, skipRest: true };
const PARTNER = { nameOnly: true, skipRest: false };
let admin: pg.Client;
let before0042: { onboarded: string; fresh: string };
let db: pg.Client;

async function newUser(label: string, userName: string | null = null): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, name) values ($1, $2) returning id", [`${label}-${randomUUID().slice(0, 8)}@example.com`, userName]);
  return id;
}

const row = async (id: string) =>
  (await db.query("select name, sports, other_sports, announcer_roles, onboarded_at, how_heard, how_heard_which, how_heard_at from users where id = $1", [id]))
    .rows[0] as {
    name: string | null;
    sports: string[];
    other_sports: string[];
    announcer_roles: string[];
    onboarded_at: Date | null;
    how_heard: string | null;
    how_heard_which: string | null;
    how_heard_at: Date | null;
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
    if (file.startsWith("0042_")) {
      before0042 = { onboarded: await newUser("was-onboarded"), fresh: await newUser("not-yet") };
      await db.query("update users set onboarded_at = '2026-11-20T12:00:00Z' where id = $1", [before0042.onboarded]);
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
    expect(await saveAboutYou(id, answers(), CONTINUE, db)).toBe(true);
    const saved = await row(id);
    expect(saved).toMatchObject({
      name: "Dana Ruiz",
      sports: ["basketball", "ice_hockey", "soccer", "other"],
      other_sports: ["Wrestling", "track and field"],
      announcer_roles: ["public_address", "color"],
    });
    expect(saved.onboarded_at).not.toBeNull();
    // Continue goes on to screen 2, so it isn't done yet.
    expect(saved.how_heard_at).toBeNull();
  });

  it("marks screen 2 done too on Not now (Jed, Dec 2: it skips both)", async () => {
    const id = await newUser("skip");
    await saveAboutYou(id, answers(), NOT_NOW, db);
    const saved = await row(id);
    expect(saved.sports).toEqual(["basketball", "ice_hockey", "soccer", "other"]);
    expect(saved.how_heard_at).not.toBeNull();
    expect(saved.how_heard).toBeNull();
  });

  it("touches no other account", async () => {
    const mine = await newUser("mine", "Mine");
    const theirs = await newUser("theirs", "Theirs");
    await saveAboutYou(mine, answers(), CONTINUE, db);
    expect(await row(theirs)).toMatchObject({ name: "Theirs", sports: [], other_sports: [], announcer_roles: [], onboarded_at: null });
  });

  it("keeps the name it has when none is typed (Not now with an empty line)", async () => {
    const id = await newUser("keep", "Pat Lee");
    await saveAboutYou(id, answers({ name: "  ", sports: [], roles: [] }), CONTINUE, db);
    expect(await row(id)).toMatchObject({ name: "Pat Lee", sports: [] });
    expect((await row(id)).onboarded_at).not.toBeNull();
  });

  it("keeps the first time it was done", async () => {
    const id = await newUser("twice");
    await saveAboutYou(id, answers(), CONTINUE, db);
    const first = (await row(id)).onboarded_at;
    await saveAboutYou(id, answers({ name: "Later" }), CONTINUE, db);
    expect((await row(id)).onboarded_at).toEqual(first);
  });

  it("changes only the name for a booth partner", async () => {
    const id = await newUser("partner");
    await db.query("update users set sports = '{football}' where id = $1", [id]);
    await saveAboutYou(id, answers({ name: "Sam Ortiz" }), PARTNER, db);
    expect(await row(id)).toMatchObject({ name: "Sam Ortiz", sports: ["football"], announcer_roles: [] });
    expect((await row(id)).onboarded_at).not.toBeNull();
    // A partner skips every other screen.
    expect((await row(id)).how_heard_at).not.toBeNull();
  });

  it("says when there's no such account", async () => {
    expect(await saveAboutYou(randomUUID(), answers(), CONTINUE, db)).toBe(false);
  });
});

describe("migration 0042", () => {
  it("marks accounts already past screen 1 as past screen 2, and no others", async () => {
    expect((await row(before0042.onboarded)).how_heard_at).toEqual(new Date("2026-11-20T12:00:00Z"));
    expect((await row(before0042.fresh)).how_heard_at).toBeNull();
  });

  it("refuses a code it doesn't know, a typed one without a pick that asks, and one over 40 characters", async () => {
    const id = await newUser("heard-bad");
    await expect(db.query("update users set how_heard = 'billboard' where id = $1", [id])).rejects.toMatchObject({ code: "23514" });
    await expect(db.query("update users set how_heard = 'announcer', how_heard_which = 'Pat' where id = $1", [id])).rejects.toMatchObject({ code: "23514" });
    await expect(db.query("update users set how_heard_which = 'Bing' where id = $1", [id])).rejects.toMatchObject({ code: "23514" });
    await expect(db.query("update users set how_heard = 'ai', how_heard_which = $2 where id = $1", [id, "x".repeat(41)])).rejects.toMatchObject({
      code: "23514",
    });
  });
});

describe("saveHowHeard", () => {
  const heard = (heard: string | null, which = "") => cleanHowHeard({ heard, which })!;

  it("saves the pick as a code and the typed one, and marks the screen done", async () => {
    const id = await newUser("heard");
    expect(await saveHowHeard(id, heard("ai", "  ChatGPT "), db)).toBe(true);
    const saved = await row(id);
    expect(saved).toMatchObject({ how_heard: "ai", how_heard_which: "ChatGPT" });
    expect(saved.how_heard_at).not.toBeNull();
  });

  it("saves a one-tap pick with nothing typed", async () => {
    const id = await newUser("heard-one-tap");
    await saveHowHeard(id, heard("announcer"), db);
    expect(await row(id)).toMatchObject({ how_heard: "announcer", how_heard_which: null });
  });

  it("keeps the pick on Not now with nothing typed (Jed, Dec 2)", async () => {
    const id = await newUser("heard-half");
    await saveHowHeard(id, heard("search"), db);
    expect(await row(id)).toMatchObject({ how_heard: "search", how_heard_which: null });
  });

  it("keeps an earlier answer when Not now comes with no pick", async () => {
    const id = await newUser("heard-two-tabs");
    await saveHowHeard(id, heard("social", "Instagram"), db);
    const first = (await row(id)).how_heard_at;
    await saveHowHeard(id, heard(null), db);
    expect(await row(id)).toMatchObject({ how_heard: "social", how_heard_which: "Instagram", how_heard_at: first });
  });

  it("touches no other account", async () => {
    const mine = await newUser("heard-mine");
    const theirs = await newUser("heard-theirs");
    await saveHowHeard(mine, heard("other", "Podcast"), db);
    expect(await row(theirs)).toMatchObject({ how_heard: null, how_heard_which: null, how_heard_at: null });
  });

  it("says when there's no such account", async () => {
    expect(await saveHowHeard(randomUUID(), heard("ai"), db)).toBe(false);
  });
});
