import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeDatabase } from "./fakeServer";
import { usageAnswer } from "./fakeUsage";

// =============================================================================
// POST /api/stats/extract since build phase 7b: the sheet is read before
// anything is saved, against the roster the upload sends beside it, so no
// saved team is read. A stand-in for OpenRouter and the database. Made-up
// players.
// =============================================================================

const create = vi.fn();
const USER = "8f3c2c1e-5b0a-4a8e-9d57-3c4f1e2a9b10";
let session: () => Promise<unknown> = async () => null;
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("@/lib/server/session", () => ({ readSession: () => session() }));
let db = fakeDatabase(usageAnswer());
vi.mock("@/lib/server/db", () => ({
  query: (...a: unknown[]) => db.module.query(...(a as [string, unknown[]])),
  queryOne: (...a: unknown[]) => db.module.queryOne(...(a as [string, unknown[]])),
  withTransaction: (fn: never) => db.module.withTransaction(fn),
}));
vi.mock("@/lib/ai/openrouter", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/ai/openrouter")>();
  const { fakeFetch } = await import("./fakeOpenRouter");
  return { ...original, createOpenRouterClient: (apiKey: string) => original.createOpenRouterClient(apiKey, fakeFetch(create)) };
});

import { POST } from "@/app/api/stats/extract/route";
import { chatReply, userParts } from "./fakeOpenRouter";

const TEAM = {
  school: "Delmar",
  mascot: "Falcons",
  sport: "basketball",
  season: "2026",
  players: [
    { key: "row-1", jersey: "00", first_name: "Devin", last_name: "Quillon" },
    { key: "row-2", jersey: "4", first_name: "Theo", last_name: "Marsh" },
  ],
};

/** `null` sends no team at all. */
function form(team: string | null = JSON.stringify(TEAM)) {
  const body = new FormData();
  body.set("format", "text");
  body.set("text", "No. | Player | PTS\n00 | Quillon | 16.9\n4 | Marsh | 8.2");
  if (team !== null) body.set("team", team);
  return body;
}

function post(body: FormData) {
  return POST(new Request("https://spotter.example/api/stats/extract", { method: "POST", headers: { "sec-fetch-site": "same-origin" }, body }));
}

describe("POST /api/stats/extract", () => {
  beforeEach(() => {
    create.mockReset();
    vi.stubEnv("OPENROUTER_API_KEY", "test-key");
    db = fakeDatabase(usageAnswer());
    session = async () => ({ id: USER, email: "a@example.com", name: null, approved: true, emailVerified: true, isAdmin: false, signedInAt: new Date() });
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("reads the sheet against the roster sent with it, and answers with the review rows' keys and the sheet's team", async () => {
    create.mockResolvedValue(
      chatReply(
        {
          team: "Delmar JV Basketball",
          players: [
            { jersey: "00", last_name: "Quillon", stats: [{ key: "pts", value: 16.9 }] },
            { jersey: "4", last_name: "Marsh", stats: [{ key: "pts", value: 8.2 }] },
          ],
          warnings: [],
        },
        { prompt_tokens: 10, completion_tokens: 5, cost: 0.00002 },
      ),
    );
    const response = await post(form());
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.roster).toEqual([
      { id: "row-1", jersey: "00", last_name: "Quillon" },
      { id: "row-2", jersey: "4", last_name: "Marsh" },
    ]);
    expect(body.team).toBe("Delmar JV Basketball");
    expect(body.blocks.map((block: { last_name: string }) => block.last_name)).toEqual(["Quillon", "Marsh"]);
    // The model spells names the roster's way: the sent roster is in the prompt.
    const sent = userParts(create.mock.calls[0][0]).map((part) => part.text ?? "").join("\n");
    expect(sent).toContain("Quillon");
    // No saved team is read.
    expect(db.statements.some((statement) => statement.text.includes("roster_players"))).toBe(false);
  });

  it("refuses a missing or broken team, and a team with no players, before the model", async () => {
    expect((await (await post(form(null))).json()).code).toBe("no_team");
    expect((await (await post(form("not json"))).json()).code).toBe("no_team");
    expect((await (await post(form(JSON.stringify({ ...TEAM, sport: "curling" })))).json()).code).toBe("no_team");
    const empty = await post(form(JSON.stringify({ ...TEAM, players: [] })));
    expect(empty.status).toBe(409);
    expect((await empty.json()).code).toBe("no_roster");
    expect(create).not.toHaveBeenCalled();
  });

  it("refuses someone signed out", async () => {
    session = async () => null;
    expect((await post(form())).status).toBe(401);
    expect(create).not.toHaveBeenCalled();
  });
});
