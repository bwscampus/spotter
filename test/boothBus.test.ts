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
    expect(actions.here(GAME, "dana")).toEqual({ here: ["Sam Ortiz"], on: [] });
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

  it("tells the others when someone's mic goes on or off, and a newcomer how it is now (Jed, Dec 30)", async () => {
    const bus = await freshCopy();
    const sam: BoothMessage[] = [];
    const dana: BoothMessage[] = [];
    bus.subscribe(GAME, "dana", "Dana Reyes", (message) => dana.push(message));
    bus.subscribe(GAME, "sam", "Sam Ortiz", (message) => sam.push(message));
    bus.setMic(GAME, "sam", "Sam Ortiz", true);
    // Saying so twice is said once.
    bus.setMic(GAME, "sam", "Sam Ortiz", true);
    expect(dana.filter((m) => m.type === "mic")).toEqual([{ type: "mic", name: "Sam Ortiz", on: true }]);
    expect(sam.filter((m) => m.type === "mic")).toEqual([]);
    expect(bus.here(GAME, "dana")).toEqual({ here: ["Sam Ortiz"], on: ["Sam Ortiz"] });
    bus.setMic(GAME, "sam", "Sam Ortiz", false);
    expect(bus.here(GAME, "dana").on).toEqual([]);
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

// Two servers for a moment, as during a deploy, with Postgres's NOTIFY between them.
describe("two processes", () => {
  const BUS = Symbol.for("statcast.booth-bus");
  type Handler = (note: { channel: string; payload: string }) => void;

  it("an 'off' that reaches the server that never heard the 'on' still arrives, once (Jed, Dec 30)", async () => {
    const heldUrl = process.env.DATABASE_URL;
    const heldBus = (globalThis as { [BUS]?: unknown })[BUS];
    const listeners: Handler[] = [];
    const notify = async (_sql: string, values?: string[]) => {
      if (values) for (const hear of listeners) hear({ channel: values[0], payload: values[1] });
      return [];
    };
    vi.doMock("pg", () => {
      class Client {
        on(event: string, hear: Handler) {
          if (event === "notification") listeners.push(hear);
        }
        connect = async () => undefined;
        end = async () => undefined;
        removeAllListeners() {}
        query = notify;
      }
      return { default: { Client }, Client };
    });
    vi.doMock("@/lib/server/db", () => ({ query: notify, sslFor: () => undefined }));
    process.env.DATABASE_URL = "postgres://nowhere/none";
    const server = async () => {
      delete (globalThis as { [BUS]?: unknown })[BUS];
      return freshCopy();
    };
    try {
      const old = await server();
      const dana: BoothMessage[] = [];
      old.subscribe(GAME, "dana", "Dana Reyes", (message) => dana.push(message));
      old.subscribe(GAME, "sam", "Sam Ortiz", () => undefined);
      old.setMic(GAME, "sam", "Sam Ortiz", true);
      const fresh = await server();
      fresh.setMic(GAME, "sam", "Sam Ortiz", false);
      fresh.setMic(GAME, "sam", "Sam Ortiz", false);
      const mics = () => dana.filter((m) => m.type === "mic").map((m) => m.type === "mic" && m.on);
      await vi.waitFor(() => expect(mics()).toEqual([true, false]));
      expect(old.here(GAME, "dana")).toEqual({ here: ["Sam Ortiz"], on: [] });
    } finally {
      vi.doUnmock("pg");
      vi.doUnmock("@/lib/server/db");
      (globalThis as { [BUS]?: unknown })[BUS] = heldBus;
      if (heldUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = heldUrl;
    }
  });
});
