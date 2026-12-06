import { afterEach, describe, expect, it, vi } from "vitest";
import type { BoothMessage } from "@/lib/booth/wire";

// The booth relay (lib/server/booth/bus.ts) inside one process. Next.js loads
// the module once for route handlers (the streams) and again for server
// actions (Remove, End game, Leave game): both copies must reach the same
// streams. The e2e test (e2e/booth.spec.ts) caught a Remove that never arrived.
// No database here, so only the in-process half runs.

const GAME = "6f1d2a4e-8b3c-4d5e-9f60-718293a4b5c6";
const PLAYER = "11111111-2222-4333-8444-555555555555";

async function freshCopy() {
  vi.resetModules();
  return import("@/lib/server/booth/bus");
}

afterEach(async () => {
  await (await freshCopy()).resetBoothBus();
});

describe("the booth relay", () => {
  it("is one per process, however many times the module is loaded", async () => {
    const streams = await freshCopy();
    const actions = await freshCopy();
    const got: BoothMessage[] = [];
    streams.subscribe(GAME, "sam", "Sam Ortiz", (message) => got.push(message));
    actions.publish(GAME, { type: "removed", by: "Dana Reyes" }, { to: "sam" });
    expect(got).toEqual([{ type: "removed", by: "Dana Reyes" }]);
    expect(actions.here(GAME, "dana")).toEqual(["Sam Ortiz"]);
  });

  it("sends to one person, to everyone but one, or to all", async () => {
    const bus = await freshCopy();
    const sam: BoothMessage[] = [];
    const dana: BoothMessage[] = [];
    bus.subscribe(GAME, "dana", "Dana Reyes", (message) => dana.push(message));
    bus.subscribe(GAME, "sam", "Sam Ortiz", (message) => sam.push(message));
    // Dana heard Sam arrive; Sam didn't hear himself.
    expect(dana).toEqual([{ type: "joined", name: "Sam Ortiz" }]);
    expect(sam).toEqual([]);
    bus.publish(GAME, { type: "open", playerId: PLAYER, by: "Sam" }, { except: "sam" });
    bus.publish(GAME, { type: "ended", by: "Dana Reyes" });
    expect(sam).toEqual([{ type: "ended", by: "Dana Reyes" }]);
    expect(dana.at(-2)).toEqual({ type: "open", playerId: PLAYER, by: "Sam" });
  });

  it("says 'left' only when a person's last stream has been closed a while", async () => {
    vi.useFakeTimers();
    try {
      const bus = await freshCopy();
      const dana: BoothMessage[] = [];
      bus.subscribe(GAME, "dana", "Dana Reyes", (message) => dana.push(message));
      const first = bus.subscribe(GAME, "sam", "Sam Ortiz", () => undefined);
      first();
      // A reload: back before the wait is up, so nobody hears he left.
      bus.subscribe(GAME, "sam", "Sam Ortiz", () => undefined);
      vi.advanceTimersByTime(bus.LEFT_AFTER_MS + 1);
      expect(dana.filter((m) => m.type === "left")).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});
