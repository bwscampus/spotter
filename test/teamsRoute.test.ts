import { beforeEach, describe, expect, it, vi } from "vitest";

// The Teams tab's Delete route with the account gate and the database faked:
// guards, the session's own id passed to the owner-scoped delete, a team that
// isn't the account's (or is already gone) as 404, and a failure as 500 with
// codes only in the log.

const gate = vi.hoisted(() => ({ result: { ok: true, user: { id: "u1" } } as unknown }));
const store = vi.hoisted(() => ({ remove: vi.fn() }));

vi.mock("@/lib/server/auth", () => ({ requireApprovedUser: async () => gate.result }));
vi.mock("@/lib/server/repo/teams", () => ({ deleteTeam: store.remove }));

const { DELETE } = await import("@/app/api/teams/[id]/route");

const TEAM = "6f1c1b7e-3a51-4c8e-9a52-0f4b8f0d2a11";

function del(id = TEAM, headers: Record<string, string> = { "sec-fetch-site": "same-origin" }) {
  return DELETE(new Request(`http://localhost/api/teams/${id}`, { method: "DELETE", headers }), { params: Promise.resolve({ id }) });
}

beforeEach(() => {
  gate.result = { ok: true, user: { id: "u1" } };
  store.remove.mockReset().mockResolvedValue(true);
});

describe("DELETE /api/teams/[id]", () => {
  it("refuses another site's page and a signed-out visitor", async () => {
    expect((await del(TEAM, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    gate.result = { ok: false, response: Response.json({ code: "signed_out" }, { status: 401 }) };
    expect((await del()).status).toBe(401);
    expect(store.remove).not.toHaveBeenCalled();
  });

  it("deletes only for the signed-in account", async () => {
    const response = await del();
    expect(response.status).toBe(204);
    expect(store.remove).toHaveBeenCalledWith("u1", TEAM);
  });

  it("another account's team, or one already gone, is not found", async () => {
    store.remove.mockResolvedValue(false);
    const response = await del();
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "not_found" });
  });

  it("a team in a live game stays, and it says why", async () => {
    store.remove.mockResolvedValue("live");
    const response = await del();
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "live" });
  });

  it("a database failure says so, and logs only its code", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    store.remove.mockRejectedValue(Object.assign(new Error("Lakeview Lakers"), { code: "57P01" }));
    const response = await del();
    expect(response.status).toBe(500);
    expect(log.mock.calls.flat().join(" ")).not.toContain("Lakeview");
    expect(log.mock.calls.flat().join(" ")).toContain("57P01");
  });
});
