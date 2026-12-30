import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

// proxy.ts: /dev pages are 404 on production, and signed-in pages send a
// signed-out visitor to sign-in, before anything renders.

const readSession = vi.fn();
vi.mock("@/lib/server/auth", () => ({ readSession: (h: Headers) => readSession(h) }));

const { config, proxy } = await import("@/proxy");
const request = (path: string, userAgent?: string) =>
  new NextRequest(new URL(path, "http://localhost:3000"), { headers: { "user-agent": userAgent ?? CHROME } });
const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const FIREFOX = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:145.0) Gecko/20100101 Firefox/145.0";
const ANDROID_FIREFOX = "Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0";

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

  it("fails closed when the session can't be read, and says so instead of asking them to sign in", async () => {
    readSession.mockRejectedValue(new Error("database down"));
    for (const path of ["/games", "/teams/abc", "/welcome", "/games/abc/live"]) {
      const response = await proxy(request(path));
      expect(response.headers.get("x-middleware-next"), path).toBeNull();
      expect(response.headers.get("location"), path).toBeNull();
      expect(response.headers.get("x-middleware-rewrite"), path).toBe("http://localhost:3000/cant-check");
      expect(response.headers.get("cache-control"), path).toBe("no-store");
    }
    // Sign-in itself opens: it's where a visitor belongs, and its form says what went wrong.
    expect((await proxy(request("/sign-in"))).headers.get("x-middleware-next")).toBe("1");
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

describe("the browser check", () => {
  it("shows Firefox on a laptop Use Chrome or Edge in place of sign-in and app pages, at the same address", async () => {
    readSession.mockResolvedValue({ id: "u1" });
    for (const path of ["/sign-in", "/teams", "/home", "/continue-on-laptop"]) {
      const response = await proxy(request(path, FIREFOX));
      expect(response.headers.get("x-middleware-rewrite"), path).toBe("http://localhost:3000/use-chrome");
      expect(response.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("never blocks a phone, whatever its browser", async () => {
    readSession.mockResolvedValue(null);
    const response = await proxy(request("/sign-in", ANDROID_FIREFOX));
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("sends a signed-out phone from the continue page to sign-in", async () => {
    readSession.mockResolvedValue(null);
    expect((await proxy(request("/continue-on-laptop?next=%2Fhome", ANDROID_FIREFOX))).headers.get("location")).toContain("/sign-in?next=");
  });

  it("sends a laptop that opens the phone's continue page straight on to its page", async () => {
    readSession.mockResolvedValue({ id: "u1" });
    expect((await proxy(request("/continue-on-laptop?next=%2Fteams"))).headers.get("location")).toBe("http://localhost:3000/teams");
    expect((await proxy(request("/continue-on-laptop?next=%2Fteams", ANDROID_FIREFOX))).headers.get("x-middleware-next")).toBe("1");
  });
});

describe("onboarding screen 1", () => {
  const fresh = { id: "u1", onboarded: false };

  it("sends a laptop that hasn't answered it to Welcome first, then to its page", async () => {
    readSession.mockResolvedValue(fresh);
    expect((await proxy(request("/teams?sort=name"))).headers.get("location")).toBe("http://localhost:3000/welcome?next=%2Fteams%3Fsort%3Dname");
    expect((await proxy(request("/home"))).headers.get("location")).toBe("http://localhost:3000/welcome");
  });

  it("never sends a phone there", async () => {
    readSession.mockResolvedValue(fresh);
    expect((await proxy(request("/home", ANDROID_FIREFOX))).headers.get("x-middleware-next")).toBe("1");
    expect((await proxy(request("/continue-on-laptop?next=%2Fhome", ANDROID_FIREFOX))).headers.get("x-middleware-next")).toBe("1");
  });

  it("shows Welcome to an account that hasn't answered it", async () => {
    readSession.mockResolvedValue(fresh);
    expect((await proxy(request("/welcome?next=%2Fgames"))).headers.get("x-middleware-next")).toBe("1");
  });

  it("sends an account that has answered or skipped it straight on, never off the site", async () => {
    readSession.mockResolvedValue({ id: "u1", onboarded: true });
    expect((await proxy(request("/welcome?next=%2Fgames"))).headers.get("location")).toBe("http://localhost:3000/games");
    expect((await proxy(request("/welcome?next=%2F%2Fevil.example"))).headers.get("location")).toBe("http://localhost:3000/home");
    expect((await proxy(request("/games"))).headers.get("x-middleware-next")).toBe("1");
  });

  it("sends a signed-out visitor to sign-in, keeping where Welcome was going", async () => {
    readSession.mockResolvedValue(null);
    expect((await proxy(request("/welcome?next=%2Fteams"))).headers.get("location")).toBe("http://localhost:3000/sign-in?next=%2Fteams");
  });

  it("shows Firefox on a laptop Use Chrome or Edge there too", async () => {
    readSession.mockResolvedValue(fresh);
    expect((await proxy(request("/welcome", FIREFOX))).headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/use-chrome");
  });

  it("lets Welcome's own save through, signed out or already done: the action answers for itself", async () => {
    readSession.mockResolvedValue({ id: "u1", onboarded: true });
    const save = new NextRequest(new URL("/welcome?next=%2Fteams", "http://localhost:3000"), {
      method: "POST",
      headers: { "user-agent": CHROME, "next-action": "abc123" },
    });
    expect((await proxy(save)).headers.get("x-middleware-next")).toBe("1");
    expect(readSession).not.toHaveBeenCalled();
  });
});

describe("onboarding screen 2", () => {
  const atScreen2 = { id: "u1", onboarded: false, welcomeStep: "how-heard" };

  it("sends a laptop past screen 1 but not screen 2 there first, then to its page", async () => {
    readSession.mockResolvedValue(atScreen2);
    expect((await proxy(request("/teams?sort=name"))).headers.get("location")).toBe("http://localhost:3000/welcome/how-heard?next=%2Fteams%3Fsort%3Dname");
    expect((await proxy(request("/home"))).headers.get("location")).toBe("http://localhost:3000/welcome/how-heard");
    expect((await proxy(request("/welcome/how-heard?next=%2Fgames"))).headers.get("x-middleware-next")).toBe("1");
  });

  it("shows only the screen that's due: no going back to screen 1, no jumping ahead to screen 2", async () => {
    readSession.mockResolvedValue(atScreen2);
    expect((await proxy(request("/welcome?next=%2Fgames"))).headers.get("location")).toBe("http://localhost:3000/welcome/how-heard?next=%2Fgames");
    readSession.mockResolvedValue({ id: "u1", onboarded: false, welcomeStep: "about" });
    expect((await proxy(request("/welcome/how-heard?next=%2Fgames"))).headers.get("location")).toBe("http://localhost:3000/welcome?next=%2Fgames");
  });

  it("sends an account past both screens straight on", async () => {
    readSession.mockResolvedValue({ id: "u1", onboarded: true });
    expect((await proxy(request("/welcome/how-heard?next=%2Fgames"))).headers.get("location")).toBe("http://localhost:3000/games");
  });

  it("never sends a phone there", async () => {
    readSession.mockResolvedValue(atScreen2);
    expect((await proxy(request("/home", ANDROID_FIREFOX))).headers.get("x-middleware-next")).toBe("1");
  });

  it("sends a signed-out visitor to sign-in, keeping where it was going", async () => {
    readSession.mockResolvedValue(null);
    expect((await proxy(request("/welcome/how-heard?next=%2Fteams"))).headers.get("location")).toBe("http://localhost:3000/sign-in?next=%2Fteams");
  });

  it("lets screen 2's own save through", async () => {
    const save = new NextRequest(new URL("/welcome/how-heard", "http://localhost:3000"), {
      method: "POST",
      headers: { "user-agent": CHROME, "next-action": "abc123" },
    });
    expect((await proxy(save)).headers.get("x-middleware-next")).toBe("1");
    expect(readSession).not.toHaveBeenCalled();
  });
});
