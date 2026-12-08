import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Migration 0043 against a real Postgres: the upload engine's spend route.
// usage_begin takes "upload" and is stopped by the dollar cap like the old
// imports; every route it took before still works. A throwaway database is
// made from every migration as the owner and dropped afterwards.

const ownerUrl = process.env.MIGRATION_DATABASE_URL;
if (!ownerUrl) throw new Error("Set MIGRATION_DATABASE_URL to the owner of a migrated database (CI's db job does).");

const DIR = new URL("../../db/migrations/", import.meta.url);
const FILES = readdirSync(DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort();
const name = `spotter_upload_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
let admin: pg.Client;
let db: pg.Client;

type Reply = { ok: boolean; code?: string; id?: string; nonce?: string };
const begin = async (owner: string, route: string) => (await db.query("select public.usage_begin($1, $2) as reply", [owner, route])).rows[0].reply as Reply;

async function newUser(): Promise<string> {
  const {
    rows: [{ id }],
  } = await db.query("insert into users (email, approved) values ($1, true) returning id", [`upload-${randomUUID().slice(0, 8)}@example.com`]);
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

describe("migration 0043", () => {
  it("reserves a row for the upload route", async () => {
    const owner = await newUser();
    const reply = await begin(owner, "upload");
    expect(reply.ok).toBe(true);
    const { rows } = await db.query("select route from usage where id = $1", [reply.id]);
    expect(rows[0].route).toBe("upload");
  });

  it("still takes every route it took before, and still refuses one it doesn't know", async () => {
    const owner = await newUser();
    for (const route of ["deepgram_token", "deepgram_keyterms", "livestats", "roster_import", "stats_import"]) {
      expect((await begin(owner, route)).ok, route).toBe(true);
    }
    expect((await begin(owner, "nope")).code).toBe("unknown_route");
  });

  it("stops uploads at the $8 daily cap (one call records at most $5)", async () => {
    const owner = await newUser();
    for (let i = 0; i < 2; i++) {
      const call = await begin(owner, "upload");
      expect(call.ok).toBe(true);
      await db.query("select public.usage_finish($1, $2, $3, true, 'openrouter', 100, 20, 0, 5, 900)", [owner, call.id, call.nonce]);
    }
    expect((await begin(owner, "upload")).code).toBe("daily_cap");
  });
});
