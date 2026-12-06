import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { accountSettings, getAccount, updateAccount } from "@/lib/server/repo/account";

// The profile window against a real Postgres (0049): an account's defaults,
// saving parts of it, and that a change reaches only that account. A
// throwaway database is made from every migration and dropped afterwards.
// Every name is made up.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_account_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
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

describe("the account", () => {
  it("starts in Light with every email switch on", async () => {
    const id = await newUser("defaults");
    expect(await accountSettings(id, db)).toEqual({ mode: "light", reminderEmails: true });
    const account = await getAccount(id, Date.now(), db);
    expect(account).toMatchObject({ name: "", sports: [], roles: [], mode: "light", reminderEmails: true, recapEmails: true, tipsEmails: true });
    expect(account?.activity.gamesCreated).toEqual([]);
  });

  it("saves only what's sent, and only on its own account", async () => {
    const id = await newUser("mine");
    const other = await newUser("theirs");
    expect(await updateAccount(id, { mode: "night" }, db)).toBe(true);
    expect(await updateAccount(id, { reminderEmails: false }, db)).toBe(true);
    expect(await updateAccount(id, { tipsEmails: false }, db)).toBe(true);
    expect(
      await updateAccount(id, { aboutYou: { name: "Dana Reyes", sports: ["basketball", "other"], otherSports: ["Wrestling"], roles: ["play_by_play"] } }, db),
    ).toBe(true);

    expect(await getAccount(id, Date.now(), db)).toMatchObject({
      name: "Dana Reyes",
      sports: ["basketball", "other"],
      otherSports: ["Wrestling"],
      roles: ["play_by_play"],
      mode: "night",
      reminderEmails: false,
      recapEmails: true,
      tipsEmails: false,
    });
    expect(await accountSettings(other, db)).toEqual({ mode: "light", reminderEmails: true });
  });

  it("keeps the name when the new one is empty", async () => {
    const id = await newUser("keep");
    await updateAccount(id, { aboutYou: { name: "Dana Reyes", sports: [], otherSports: [], roles: [] } }, db);
    await updateAccount(id, { aboutYou: { name: null, sports: ["football"], otherSports: [], roles: [] } }, db);
    expect(await getAccount(id, Date.now(), db)).toMatchObject({ name: "Dana Reyes", sports: ["football"] });
  });

  it("refuses a mode that isn't Light or Night booth", async () => {
    const id = await newUser("mode");
    await expect(db.query("update users set display_mode = 'dark' where id = $1", [id])).rejects.toMatchObject({ code: "23514" });
  });
});
