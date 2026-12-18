import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The widget route's door (Jed, Dec 18). With the database faked, so a refusal
// that reached the query would show up as a call. The counts themselves are
// checked against a real Postgres in test/db/statsToday.test.ts.

const store = vi.hoisted(() => ({ queryOne: vi.fn() }));
vi.mock("@/lib/server/db", () => ({ queryOne: store.queryOne }));
// connection() only works inside a running request; here it just returns.
vi.mock("next/server", () => ({ connection: async () => undefined }));

const { GET } = await import("@/app/api/stats/today/route");

const TOKEN = "a-made-up-stats-token-for-tests-0123456789";

function get(authorization?: string) {
  return GET(new Request("http://localhost/api/stats/today", { headers: authorization === undefined ? {} : { authorization } }));
}

describe("GET /api/stats/today's door", () => {
  beforeEach(() => {
    store.queryOne.mockReset();
    store.queryOne.mockResolvedValue({ day: "2026-12-18", signups: 1, games: 2, visitors: 3 });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("answers 404 with nothing in it when no token is set on the server", async () => {
    vi.stubEnv("STATS_TOKEN", "");
    const response = await get(`Bearer ${TOKEN}`);
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
    expect(store.queryOne).not.toHaveBeenCalled();
  });

  it("answers 404 for no header, a wrong token, or another scheme", async () => {
    vi.stubEnv("STATS_TOKEN", TOKEN);
    for (const header of [undefined, "", TOKEN, `Bearer ${TOKEN}x`, `Bearer ${"b".repeat(TOKEN.length)}`, `Basic ${TOKEN}`]) {
      const response = await get(header);
      expect(response.status, String(header)).toBe(404);
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
    expect(store.queryOne).not.toHaveBeenCalled();
  });

  it("answers 404 even for the right words when the token is shorter than 32 characters", async () => {
    vi.stubEnv("STATS_TOKEN", "short-token");
    const response = await get("Bearer short-token");
    expect(response.status).toBe(404);
    expect(store.queryOne).not.toHaveBeenCalled();
  });

  it("answers the three counts and the day, and nothing else, for the right token", async () => {
    vi.stubEnv("STATS_TOKEN", TOKEN);
    const response = await get(`Bearer ${TOKEN}`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ day: "2026-12-18", signups: 1, games: 2, visitors: 3 });
  });

  it("answers 503 with no detail when the database fails", async () => {
    vi.stubEnv("STATS_TOKEN", TOKEN);
    store.queryOne.mockRejectedValue(new Error("connection refused: postgres.railway.internal"));
    const response = await get(`Bearer ${TOKEN}`);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ ok: false });
  });
});
