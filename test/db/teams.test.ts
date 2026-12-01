import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// The team page's reads and its one write (build phase 7a), against a real
// database: a pronunciation saves to one player on one of the signed-in
// account's teams, and another account's team or player is a 404. Made up.

if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL to the app_rw_login role of a migrated database.");

type User = { id: string; email: string; name: null; approved: boolean; isAdmin: boolean; emailVerified: boolean; signedInAt: Date; onboarded?: boolean };
let current: User | null = null;
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/server/session", () => ({ readSession: async () => current }));

import { PATCH as patchPlayer } from "@/app/api/rosters/[id]/players/[playerId]/route";
import { PUT as putRoster } from "@/app/api/rosters/route";
import { getPool, query, queryOne } from "@/lib/server/db";
import { gamesForTeam, gamesPerTeam, getTeamDetail, listRosters } from "@/lib/server/repo/rosters";

const call = (teamId: string, playerId: string, body: unknown, headers: Record<string, string> = {}) =>
  patchPlayer(
    new Request(`https://spotter.test/api/rosters/${teamId}/players/${playerId}`, {
      method: "PATCH",
      headers: { "sec-fetch-site": "same-origin", "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: teamId, playerId }) },
  );

async function makeUser(): Promise<User> {
  const row = await queryOne<{ id: string }>("insert into users (google_sub, email, approved) values ($1, $2, true) returning id", [`teams-${randomUUID()}`, `teams-${randomUUID()}@example.com`]);
  return { id: row!.id, email: "x@example.com", name: null, approved: true, isAdmin: false, emailVerified: true, signedInAt: new Date() };
}

async function makeTeam(owner: string, school: string): Promise<{ id: string; players: string[] }> {
  const team = await queryOne<{ id: string }>("insert into rosters (owner_id, school, sport, roster_key, primary_color) values ($1, $2, 'football', $3, '#1b2a4a') returning id", [
    owner,
    school,
    `${school}|${randomUUID()}`,
  ]);
  const players: string[] = [];
  for (const [index, [last, said]] of [
    ["Castellano", ["kass-teh-YAH-no", "kass-TELL-ah-no"]],
    ["Whitford", []],
  ].entries()) {
    const row = await queryOne<{ id: string }>(
      "insert into roster_players (roster_id, owner_id, sort_order, jersey, last_name, pronunciations) values ($1, $2, $3, $4, $5, $6) returning id",
      [team!.id, owner, index, index === 0 ? "22" : "7", last, said],
    );
    players.push(row!.id);
  }
  return { id: team!.id, players };
}

let alice: User;
let bob: User;
let mine: { id: string; players: string[] };
let theirs: { id: string; players: string[] };

beforeAll(async () => {
  alice = await makeUser();
  bob = await makeUser();
  mine = await makeTeam(alice.id, "Valley Ridge");
  theirs = await makeTeam(bob.id, "Harbor Prep");
});

afterAll(async () => {
  await query("delete from users where id = any($1::uuid[])", [[alice.id, bob.id]]);
  await getPool().end();
});

const said = async (playerId: string) => (await queryOne<{ pronunciations: string[] }>("select pronunciations from roster_players where id = $1", [playerId]))!.pronunciations;

describe("the team page's reads", () => {
  it("count the players with no pronunciation, and read the team's colour", async () => {
    const team = (await listRosters(alice.id)).find((each) => each.id === mine.id);
    expect(team).toMatchObject({ color: "#1b2a4a", missingPronunciations: 1, playerCount: 2 });
  });

  it("give the players with their own ids, and nothing for another account's team", async () => {
    const detail = await getTeamDetail(alice.id, mine.id);
    expect(detail?.players.map((player) => [player.id, player.last, player.pronunciations[0] ?? null])).toEqual([
      [mine.players[0], "Castellano", "kass-teh-YAH-no"],
      [mine.players[1], "Whitford", null],
    ]);
    expect(await getTeamDetail(alice.id, theirs.id)).toBeNull();
  });

  it("count and list only this account's games that use the team", async () => {
    await query("insert into called_games (owner_id, status, started_at, game_date, sport, away_roster_id) values ($1, 'draft', null, '2026-12-04', 'football', $2)", [alice.id, mine.id]);
    expect((await gamesPerTeam(alice.id))[mine.id]).toBe(1);
    expect(await gamesForTeam(alice.id, mine.id)).toMatchObject([{ date: "2026-12-04", awaySchool: "Valley Ridge", status: "draft" }]);
    expect((await gamesPerTeam(bob.id))[mine.id]).toBeUndefined();
    expect(await gamesForTeam(bob.id, mine.id)).toEqual([]);
  });
});

describe("PATCH /api/rosters/[id]/players/[playerId]", () => {
  it("saves the signed-in account's player's pronunciations: the box replaces them, comma separated", async () => {
    current = alice;
    expect((await call(mine.id, mine.players[0], { pronunciation: "  kass-teh-YAH-noh ,kass-TELL-ah-no" })).status).toBe(200);
    expect(await said(mine.players[0])).toEqual(["kass-teh-YAH-noh", "kass-TELL-ah-no"]);
    expect((await call(mine.id, mine.players[0], { pronunciation: "kass-teh-YAH-noh" })).status).toBe(200);
    expect(await said(mine.players[0])).toEqual(["kass-teh-YAH-noh"]);
    expect((await call(mine.id, mine.players[1], { pronunciation: "WIT-ferd" })).status).toBe(200);
    expect(await said(mine.players[1])).toEqual(["WIT-ferd"]);
  });

  it("clears one with an empty box", async () => {
    current = alice;
    expect((await call(mine.id, mine.players[1], { pronunciation: "" })).status).toBe(200);
    expect(await said(mine.players[1])).toEqual([]);
  });

  it("is a 404 for another account's team or player, and changes nothing", async () => {
    current = alice;
    expect((await call(theirs.id, theirs.players[0], { pronunciation: "X" })).status).toBe(404);
    // Her own team's id with his player's id: still not hers.
    expect((await call(mine.id, theirs.players[0], { pronunciation: "X" })).status).toBe(404);
    expect(await said(theirs.players[0])).toEqual(["kass-teh-YAH-no", "kass-TELL-ah-no"]);
  });

  it("refuses a bad body, a cross-site request, and someone signed out", async () => {
    current = alice;
    expect((await call(mine.id, mine.players[0], { pronunciation: "x".repeat(201) })).status).toBe(400);
    expect((await call(mine.id, mine.players[0], { pronunciation: "X", jersey: "99" })).status).toBe(400);
    expect((await call(mine.id, mine.players[0], { pronunciation: ["X"] })).status).toBe(400);
    expect((await call(mine.id, mine.players[0], { pronunciation: "X" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await call("not-an-id", mine.players[0], { pronunciation: "X" })).status).toBe(404);
    current = null;
    expect((await call(mine.id, mine.players[0], { pronunciation: "X" })).status).toBe(401);
  });
});

describe("starters (migration 0038)", () => {
  const save = (players: unknown[]) =>
    putRoster(
      new Request("https://spotter.test/api/rosters", {
        method: "PUT",
        headers: { "sec-fetch-site": "same-origin", "content-type": "application/json" },
        body: JSON.stringify({
          p_roster: { school: "Mesa Verde", mascot: null, sport: "basketball", gender: null, level: null, season: "2026", primary_color: null },
          p_players: players,
        }),
      }),
    );
  const player = (jersey: string, last_name: string, extra: Record<string, unknown> = {}) => ({
    jersey,
    first_name: null,
    last_name,
    position: null,
    grade: null,
    height: null,
    weight: null,
    pronunciations: [],
    spoken_forms: [],
    spot_mode: "normal",
    season_stats: null,
    season_lines: [],
    stats_as_of: null,
    heard_as: [],
    facts: [],
    ...extra,
  });

  it("saves the upload's starter ticks, and a client that sends none (v1) saves no starters", async () => {
    current = alice;
    const response = await save([player("00", "Villanueva", { starter: true }), player("4", "Mbatha", { starter: false }), player("12", "Okafor")]);
    expect(response.status).toBe(200);
    const { id } = (await response.json()) as { id: string };
    const rows = await query<{ last_name: string; starter: boolean }>("select last_name, starter from roster_players where roster_id = $1 order by sort_order", [id]);
    expect(rows).toEqual([
      { last_name: "Villanueva", starter: true },
      { last_name: "Mbatha", starter: false },
      { last_name: "Okafor", starter: false },
    ]);
  });

  it("refuses a starter that isn't true or false", async () => {
    current = alice;
    expect((await save([player("5", "Ruiz", { starter: "yes" })])).status).toBe(400);
  });
});
