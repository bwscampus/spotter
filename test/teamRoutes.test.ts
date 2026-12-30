import { beforeEach, describe, expect, it, vi } from "vitest";

// The team page's routes with the account gate and the database faked: the
// guards, the session's own id passed on, edits checked before they're saved,
// another account's team or player as 404, and codes only in the log.

const gate = vi.hoisted(() => ({ result: { ok: true, user: { id: "u1" } } as unknown }));
const store = vi.hoisted(() => ({ update: vi.fn(), add: vi.fn(), remove: vi.fn(), upload: vi.fn(), look: vi.fn() }));

vi.mock("@/lib/server/auth", () => ({ requireApprovedUser: async () => gate.result }));
vi.mock("@/lib/server/repo/players", () => ({ updatePlayer: store.update, addPlayer: store.add, deletePlayer: store.remove }));
vi.mock("@/lib/server/teamUpdate", () => ({ updateTeamFromFiles: store.upload, lookAtRoster: store.look }));

const players = await import("@/app/api/teams/[id]/players/route");
const one = await import("@/app/api/teams/[id]/players/[playerId]/route");
const upload = await import("@/app/api/teams/[id]/upload/route");

const TEAM = "6f1c1b7e-3a51-4c8e-9a52-0f4b8f0d2a11";
const PLAYER = "0b8a3c1e-7f22-4d0a-8e5b-2c9d1f6a4e33";
const SAME = { "sec-fetch-site": "same-origin", "content-type": "application/json" };

const req = (method: string, body?: unknown, headers: Record<string, string> = SAME) =>
  new Request("http://localhost/api/teams/x", { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
const ctx = { params: Promise.resolve({ id: TEAM, playerId: PLAYER }) };

beforeEach(() => {
  gate.result = { ok: true, user: { id: "u1" } };
  store.update.mockReset().mockResolvedValue(true);
  store.add.mockReset().mockImplementation(async (_o, _t, player, id) => ({ ...player, id: id ?? "new" }));
  store.remove.mockReset().mockResolvedValue(true);
  store.upload.mockReset().mockResolvedValue({ ok: true, players: [], notes: ["Two players wear #7."] });
});

describe("the team page's routes", () => {
  it("refuse another site's page and a signed-out visitor", async () => {
    expect((await one.PATCH(req("PATCH", { patch: { grade: "Sr." } }, { "sec-fetch-site": "cross-site" }), ctx)).status).toBe(403);
    gate.result = { ok: false, response: Response.json({ code: "signed_out" }, { status: 401 }) };
    expect((await one.PATCH(req("PATCH", { patch: { grade: "Sr." } }), ctx)).status).toBe(401);
    expect((await one.DELETE(req("DELETE"), ctx)).status).toBe(401);
    expect((await players.POST(req("POST", { player: { last: "Okafor" } }), ctx)).status).toBe(401);
    expect((await upload.POST(req("POST", { files: [] }), ctx)).status).toBe(401);
    expect(store.update).not.toHaveBeenCalled();
    expect(store.upload).not.toHaveBeenCalled();
  });

  it("an edit is checked, then saved for the signed-in account only", async () => {
    expect((await one.PATCH(req("PATCH", { patch: { pronunciation: " mar-TEE-nez " } }), ctx)).status).toBe(200);
    expect(store.update).toHaveBeenCalledWith("u1", TEAM, PLAYER, { pronunciation: "mar-TEE-nez" });
    const refused = await one.PATCH(req("PATCH", { patch: { last: "" } }), ctx);
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({ error: "A player needs a name." });
  });

  it("another account's player, or one already gone, is not found", async () => {
    store.update.mockResolvedValue(false);
    store.remove.mockResolvedValue(false);
    expect((await one.PATCH(req("PATCH", { patch: { grade: "Sr." } }), ctx)).status).toBe(404);
    expect((await one.DELETE(req("DELETE"), ctx)).status).toBe(404);
    store.add.mockResolvedValue(null);
    expect((await players.POST(req("POST", { player: { last: "Okafor" } }), ctx)).status).toBe(404);
  });

  it("adds a player, or puts a deleted one back with its own id", async () => {
    const added = await players.POST(req("POST", { player: { jersey: "9", last: "Marchand" } }), ctx);
    expect(added.status).toBe(201);
    expect(store.add).toHaveBeenCalledWith("u1", TEAM, expect.objectContaining({ jersey: "9", last: "Marchand" }), undefined);
    await players.POST(req("POST", { player: { last: "Okafor", sortOrder: 2 }, id: PLAYER }), ctx);
    expect(store.add).toHaveBeenLastCalledWith("u1", TEAM, expect.objectContaining({ sortOrder: 2 }), PLAYER);
  });

  it("a put-back with an id that isn't one is refused, and a taken id reads as not found", async () => {
    expect((await players.POST(req("POST", { player: { last: "Okafor" }, id: "abc" }), ctx)).status).toBe(400);
    expect(store.add).not.toHaveBeenCalled();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    store.add.mockRejectedValue(Object.assign(new Error("dup"), { code: "23505" }));
    expect((await players.POST(req("POST", { player: { last: "Okafor" }, id: PLAYER }), ctx)).status).toBe(404);
  });

  it("an upload goes on this team as a new roster unless it says add", async () => {
    const response = await upload.POST(req("POST", { files: [], mode: "add" }), ctx);
    expect(await response.json()).toEqual({ ok: true, players: [], notes: ["Two players wear #7."] });
    expect(store.upload).toHaveBeenCalledWith("u1", TEAM, [], "add");
    await upload.POST(req("POST", { files: [], mode: "anything" }), ctx);
    expect(store.upload).toHaveBeenLastCalledWith("u1", TEAM, [], "replace");
    store.upload.mockResolvedValue({ ok: false, code: "other_team", message: null });
    const other = await upload.POST(req("POST", { files: [] }), ctx);
    expect(other.status).toBe(422);
    expect(await other.json()).toMatchObject({ code: "other_team" });
  });

  it("what a new roster would change is told, with nothing saved", async () => {
    store.upload.mockClear();
    const changes = { removed: ["#99 Ann Bell"], changed: [], season: null };
    store.look.mockResolvedValue({ ok: true, changes });
    const response = await upload.POST(req("POST", { files: [], mode: "look" }), ctx);
    expect(await response.json()).toEqual({ ok: true, changes });
    expect(store.look).toHaveBeenCalledWith("u1", TEAM, []);
    expect(store.upload).not.toHaveBeenCalled();
    store.look.mockResolvedValue({ ok: false, code: "not_found", message: null });
    expect((await upload.POST(req("POST", { files: [], mode: "look" }), ctx)).status).toBe(404);
  });

  it("a database failure says so, and logs only its code", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    store.update.mockRejectedValue(Object.assign(new Error("Marcus Okafor"), { code: "57P01" }));
    expect((await one.PATCH(req("PATCH", { patch: { grade: "Sr." } }), ctx)).status).toBe(500);
    expect(log.mock.calls.flat().join(" ")).not.toContain("Okafor");
    expect(log.mock.calls.flat().join(" ")).toContain("57P01");
  });
});
