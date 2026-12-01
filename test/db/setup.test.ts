import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Setup's choices (build phase 5), against a real database: the profile route
// saves only the signed-in account's own row, takes only what it should, and
// the columns from migration 0037 refuse anything else. The session is
// stubbed; the route, the repo SQL and Postgres are real. Made-up accounts.

if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL to the app_rw_login role of a migrated database.");

type User = { id: string; email: string; name: string | null; approved: boolean; isAdmin: boolean; emailVerified: boolean; signedInAt: Date; onboarded?: boolean };
let current: User | null = null;
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/server/session", () => ({ readSession: async () => current }));

import { PATCH as patchProfile } from "@/app/api/me/profile/route";
import { getPool, query, queryOne } from "@/lib/server/db";
import { getBoardChoices } from "@/lib/server/repo/account";

const call = (body: unknown, headers: Record<string, string> = {}) =>
  patchProfile(
    new Request("https://spotter.test/api/me/profile", {
      method: "PATCH",
      headers: { "sec-fetch-site": "same-origin", "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
  );

async function makeUser(name: string | null): Promise<User> {
  const row = await queryOne<{ id: string }>("insert into users (google_sub, email, name, approved) values ($1, $2, $3, true) returning id", [
    `setup-${randomUUID()}`,
    `setup-${randomUUID()}@example.com`,
    name,
  ]);
  return { id: row!.id, email: "x@example.com", name, approved: true, isAdmin: false, emailVerified: true, signedInAt: new Date() };
}

let alice: User;
let bob: User;

beforeAll(async () => {
  alice = await makeUser("Alice Example");
  bob = await makeUser(null);
});

afterAll(async () => {
  await query("delete from users where id = any($1::uuid[])", [[alice.id, bob.id]]);
  await getPool().end();
});

describe("PATCH /api/me/profile", () => {
  it("starts every account on the defaults: the sport's own board, home on the right", async () => {
    expect(await getBoardChoices(alice.id)).toEqual({ displayName: null, footballTemplate: null, basketballTemplate: null, homeSide: "right", accountName: "Alice Example" });
  });

  it("saves the signed-in account's own choices, and only the keys sent", async () => {
    current = alice;
    expect((await call({ display_name: "  Coach A ", football_template: "F2" })).status).toBe(200);
    expect(await getBoardChoices(alice.id)).toMatchObject({ displayName: "Coach A", footballTemplate: "F2", basketballTemplate: null, homeSide: "right" });
    expect((await call({ basketball_template: "B3", court_home_side: "left" })).status).toBe(200);
    expect(await getBoardChoices(alice.id)).toMatchObject({ displayName: "Coach A", footballTemplate: "F2", basketballTemplate: "B3", homeSide: "left" });
    // An empty name goes back to the sign-in's name.
    expect((await call({ display_name: "" })).status).toBe(200);
    expect((await getBoardChoices(alice.id)).displayName).toBeNull();
  });

  it("never touches another account, whatever the body says", async () => {
    current = alice;
    // The body can't name an account: an extra key is refused outright.
    expect((await call({ football_template: "F3", id: bob.id })).status).toBe(400);
    expect((await call({ football_template: "F3", owner_id: bob.id })).status).toBe(400);
    expect(await getBoardChoices(bob.id)).toMatchObject({ footballTemplate: null, basketballTemplate: null, homeSide: "right" });
    expect((await getBoardChoices(alice.id)).footballTemplate).toBe("F2");
  });

  it("refuses values that are not on the lists, and a signed-out or cross-site request", async () => {
    current = alice;
    for (const bad of [{ football_template: "B1" }, { basketball_template: "F1" }, { court_home_side: "up" }, { display_name: "x".repeat(61) }, { is_admin: true }, {}]) {
      expect((await call(bad)).status, JSON.stringify(bad)).toBe(400);
    }
    expect((await call({ football_template: "F1" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    current = null;
    expect((await call({ football_template: "F1" })).status).toBe(401);
  });
});

describe("the columns themselves (0037)", () => {
  it("refuse a template from the wrong list, a side that isn't one, and an over-long name", async () => {
    await expect(query("update users set football_template = 'B1' where id = $1", [bob.id])).rejects.toMatchObject({ code: "23514" });
    await expect(query("update users set basketball_template = 'F1' where id = $1", [bob.id])).rejects.toMatchObject({ code: "23514" });
    await expect(query("update users set court_home_side = 'middle' where id = $1", [bob.id])).rejects.toMatchObject({ code: "23514" });
    await expect(query("update users set display_name = $2 where id = $1", [bob.id, "x".repeat(61)])).rejects.toMatchObject({ code: "23514" });
    await expect(query("update users set display_name = '' where id = $1", [bob.id])).rejects.toMatchObject({ code: "23514" });
  });
});
