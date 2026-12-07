import { describe, expect, it } from "vitest";
import { errorLine } from "@/lib/errorLine";

const NOW = new Date("2026-12-06T20:00:00Z");

describe("errorLine (OPS-6)", () => {
  it("carries the request id, the route pattern and the error's name, code and digest", () => {
    const err = Object.assign(new TypeError("relation users refused row (Kettle Creek, 22)"), { code: "23505", digest: "123456789" });
    const line = errorLine(
      err,
      { method: "POST", headers: { "x-railway-request-id": "abc-123_XY" } },
      { routePath: "/join/[token]", routeType: "render" },
      NOW,
    );
    expect(line).toEqual({
      at: "2026-12-06T20:00:00.000Z",
      level: "error",
      event: "request_error",
      request_id: "abc-123_XY",
      method: "POST",
      route: "/join/[token]",
      kind: "render",
      error: "TypeError",
      code: "23505",
      digest: "123456789",
    });
  });

  it("never carries the message, and drops anything that isn't a plain code", () => {
    const line = errorLine(
      { name: "Error: Jordan Ellis <a@b.c>", code: "x".repeat(500), digest: { nested: true } },
      { method: "GET", headers: { "x-railway-request-id": ["first id", "second"] } },
      { routePath: "/api/teams/[id]/upload", routeType: "route" },
      NOW,
    );
    expect(JSON.stringify(line)).not.toMatch(/Jordan|Kettle/);
    expect(line).toMatchObject({ request_id: null, error: "object", code: null, digest: null });
  });

  it("a thrown string or nothing at all still makes a line", () => {
    expect(errorLine("boom", { method: "GET", headers: {} }, { routePath: "/home", routeType: "render" }, NOW)).toMatchObject({
      error: "string",
      request_id: null,
    });
    expect(errorLine(undefined, { method: "GET", headers: {} }, { routePath: "/home", routeType: "render" }, NOW).error).toBe("undefined");
  });
});
