import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// proxy.ts: /dev pages are 404 on production, and signed-in pages send a
// signed-out visitor to sign-in, before anything renders.

const readSession = vi.fn();
vi.mock("@/lib/server/auth", () => ({ readSession: (h: Headers) => readSession(h) }));

const { config, proxy } = await import("@/proxy");
const request = (path: string) => new NextRequest(new URL(path, "http://localhost:3000"));

afterEach(() => {
  vi.unstubAllEnvs();
  readSession.mockReset();
});

describe("the /dev proxy", () => {
  it("lets /dev pages through on testrun2", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "testrun2");
    const response = await proxy(request("/dev/styleguide"));
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("answers 404 on production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "production");
    const response = await proxy(request("/dev/styleguide"));
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("never matches /api (a proxy would buffer upload bodies)", () => {
    for (const m of config.matcher) expect(m.startsWith("/api")).toBe(false);
  });
});

describe("the sign-in gate", () => {
  it("sends a signed-out visitor to sign-in, remembering the page", async () => {
    readSession.mockResolvedValue(null);
    const response = await proxy(request("/teams?sort=name"));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/sign-in?next=%2Fteams%3Fsort%3Dname");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("sends a visitor to Home's sign-in without a next when they asked for Home", async () => {
    readSession.mockResolvedValue(null);
    expect((await proxy(request("/home"))).headers.get("location")).toBe("http://localhost:3000/sign-in");
  });

  it("fails closed when the session can't be read", async () => {
    readSession.mockRejectedValue(new Error("database down"));
    expect((await proxy(request("/games"))).status).toBe(307);
  });

  it("lets a signed-in visitor through", async () => {
    readSession.mockResolvedValue({ id: "u1" });
    expect((await proxy(request("/teams/abc"))).headers.get("x-middleware-next")).toBe("1");
  });

  it("sends a signed-in visitor on from the Sign-In screen, never off the site", async () => {
    readSession.mockResolvedValue({ id: "u1" });
    expect((await proxy(request("/sign-in?next=%2Fgames"))).headers.get("location")).toBe("http://localhost:3000/games");
    expect((await proxy(request("/sign-in?next=%2F%2Fevil.example"))).headers.get("location")).toBe("http://localhost:3000/home");
  });

  it("redirects to the site's own address on Railway, never the container's localhost", async () => {
    vi.stubEnv("APP_URL", "https://spotter-testrun2.up.railway.app");
    readSession.mockResolvedValue(null);
    expect((await proxy(request("/games"))).headers.get("location")).toBe("https://spotter-testrun2.up.railway.app/sign-in?next=%2Fgames");
  });

  it("leaves a signed-out visitor on the Sign-In screen", async () => {
    readSession.mockResolvedValue(null);
    expect((await proxy(request("/sign-in"))).headers.get("x-middleware-next")).toBe("1");
  });
});
