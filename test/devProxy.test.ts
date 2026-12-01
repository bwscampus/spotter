import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { config, proxy } from "@/proxy";

// /dev pages are 404 on production, answered by proxy.ts before anything renders.

const request = (path: string) => new NextRequest(new URL(path, "http://localhost:3000"));

afterEach(() => vi.unstubAllEnvs());

describe("the /dev proxy", () => {
  it("lets /dev pages through on a laptop and on testrun2", () => {
    vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "testrun2");
    expect(proxy(request("/dev/styleguide")).status).toBe(200);
    expect(proxy(request("/dev/styleguide")).headers.get("x-middleware-next")).toBe("1");
  });

  it("answers 404 on production", () => {
    vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "production");
    const response = proxy(request("/dev/styleguide/home"));
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("matches /dev only, never /api (a proxy would buffer upload bodies)", () => {
    expect(config.matcher).toEqual(["/dev", "/dev/:path*"]);
    for (const m of config.matcher) expect(m.startsWith("/api")).toBe(false);
  });
});
