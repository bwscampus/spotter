import { beforeEach, describe, expect, it, vi } from "vitest";

// Onboarding screen 3's save route with the account gate and the database
// faked: guards, a team that isn't complete, no roster, a refusal from the
// database said as it is, and the board on success. Every name is made up.

const gate = vi.hoisted(() => ({ result: { ok: true, user: { id: "u1" } } as unknown }));
const store = vi.hoisted(() => ({ save: vi.fn() }));

vi.mock("@/lib/server/auth", () => ({ requireApprovedUser: async () => gate.result }));
vi.mock("@/lib/server/firstTeam", () => ({ saveFirstTeam: store.save }));

const { POST } = await import("@/app/api/onboarding/first-team/route");

const roster = {
  index: 0,
  ok: true,
  kinds: ["roster"],
  team: { school: "Lakeview", mascot: "Lakers", level: "varsity", sport: "Football", sportCode: "football", season: "2026-27" },
  players: [{ number: "7", first: "Owen", last: "Harrow", position: "TE", grade: "Sr.", height: null, weight: null, pronunciation: null, unsure: false }],
  stats: [],
  schedule: [],
};
const team = { name: "Lakeview", mascot: "Lakers", sport: "football", season: "2026-27" };

function post(body: unknown, headers: Record<string, string> = { "sec-fetch-site": "same-origin" }) {
  return POST(
    new Request("http://localhost/api/onboarding/first-team", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json", ...headers },
    }),
  );
}

beforeEach(() => {
  gate.result = { ok: true, user: { id: "u1" } };
  store.save.mockReset().mockResolvedValue({ ok: true, teamId: "t1" });
  vi.spyOn(console, "info").mockImplementation(() => undefined);
});

describe("POST /api/onboarding/first-team", () => {
  it("refuses another site's page and a signed-out visitor", async () => {
    expect((await post({ team, files: [roster] }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    gate.result = { ok: false, response: Response.json({ code: "signed_out" }, { status: 401 }) };
    expect((await post({ team, files: [roster] })).status).toBe(401);
    expect(store.save).not.toHaveBeenCalled();
  });

  it("needs the team's name, mascot and sport", async () => {
    const response = await post({ team: { ...team, mascot: "" }, files: [roster] });
    expect(await response.json()).toMatchObject({ code: "team_incomplete" });
    expect(store.save).not.toHaveBeenCalled();
  });

  it("needs a roster in the files", async () => {
    const response = await post({ team, files: [{ ...roster, kinds: ["stats"], players: [] }] });
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ code: "no_roster" });
  });

  it("saves the team for the signed-in account and answers its board", async () => {
    const response = await post({ team: { ...team, name: "Lakeview High School" }, files: [roster], unread: 1 });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.board).toMatchObject({ name: "Lakeview", mascot: "Lakers", players: [{ number: "7", last: "Harrow" }], notes: ["One file couldn't be read."] });
    expect(store.save).toHaveBeenCalledWith("u1", expect.objectContaining({ roster: expect.objectContaining({ school: "Lakeview", sport: "football" }) }));
  });

  it("says the database's own refusal, like the team limit", async () => {
    store.save.mockResolvedValue({
      ok: false,
      message: "You have 60 teams saved, the most Spotter keeps. Delete one you no longer call before adding another.",
    });
    const response = await post({ team, files: [roster] });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: expect.stringContaining("60 teams") });
  });
});
