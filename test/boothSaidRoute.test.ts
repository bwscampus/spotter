import { beforeEach, describe, expect, it, vi } from "vitest";

// What was said crosses the booth as short ids and nothing else (Jed, Jan 1; TECH_RULES, "The booth relay stores nothing").

const USER = "11111111-1111-4111-8111-111111111111";
const GAME = "22222222-2222-4222-8222-222222222222";
const mocks = vi.hoisted(() => ({ gate: vi.fn(), role: vi.fn(), publish: vi.fn() }));
vi.mock("@/lib/server/auth", () => ({ requireApprovedUser: mocks.gate }));
vi.mock("@/lib/server/repo/booth", () => ({ boothRole: mocks.role }));
vi.mock("@/lib/server/booth/bus", () => ({ publish: mocks.publish }));

import { POST } from "@/app/api/booth/[gameId]/said/route";

const ID = "0a1b2c3d4e5";
const post = (body: unknown, headers: Record<string, string> = { origin: "http://localhost:3000" }) =>
  POST(
    new Request(`http://localhost:3000/api/booth/${GAME}/said`, {
      method: "POST",
      headers: { "content-type": "application/json", host: "localhost:3000", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ gameId: GAME }) },
  );

beforeEach(() => {
  vi.clearAllMocks();
  mocks.gate.mockResolvedValue({ ok: true, user: { id: USER } });
  mocks.role.mockResolvedValue({ state: "on", name: "Sam Ortiz" });
});

describe("POST /api/booth/[gameId]/said", () => {
  it("passes ids on to everybody else in the booth, with nobody's name and no words", async () => {
    const res = await post({ ids: [ID], past: false, ask: false, words: "averaging 18 a game" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toMatch(/no-store/);
    expect(mocks.publish.mock.calls).toEqual([[GAME, { type: "said", ids: [ID], past: false, ask: false }, { except: USER }]]);
  });

  it("an empty list only asks", async () => {
    expect((await post({ ids: [], past: true, ask: true })).status).toBe(200);
    expect((await post({ ids: [], past: true })).status).toBe(400);
    expect(mocks.publish).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["words", { ids: ["Bell leads the league"] }],
    ["a player's id", { ids: [USER] }],
    ["too many", { ids: Array.from({ length: 401 }, () => ID) }],
    ["no list", { said: ID }],
    ["not JSON", "averaging 18"],
  ])("refuses %s", async (_, body) => {
    expect((await post(body)).status).toBe(400);
    expect(mocks.publish).not.toHaveBeenCalled();
  });

  it("only for somebody in the booth of a game that's on, from our own page", async () => {
    mocks.role.mockResolvedValue(null);
    expect((await post({ ids: [ID] })).status).toBe(404);
    mocks.role.mockResolvedValue({ state: "ended", name: "Sam Ortiz" });
    expect((await post({ ids: [ID] })).status).toBe(404);
    mocks.gate.mockResolvedValue({ ok: false, response: new Response(null, { status: 401 }) });
    expect((await post({ ids: [ID] })).status).toBe(401);
    expect((await post({ ids: [ID] }, { origin: "https://elsewhere.example" })).status).toBe(403);
    expect(mocks.publish).not.toHaveBeenCalled();
  });
});
