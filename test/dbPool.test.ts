import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A database that restarts drops every connection, the idle ones too. The app keeps going on new ones, and the log gets
// a code, never the connection (it holds the address and more). Dec 30.

const made = vi.hoisted(() => ({ pool: null as unknown as EventEmitter & { connect: ReturnType<typeof vi.fn> } }));
vi.mock("pg", async () => {
  const { EventEmitter: Emitter } = await import("node:events");
  class Pool extends Emitter {
    connect = vi.fn();
    constructor() {
      super();
      made.pool = this as never;
    }
  }
  return { default: { types: { setTypeParser: () => {} } }, Pool };
});

const lost = Object.assign(new Error("terminating connection"), { code: "57P01", client: { password: "secret-word" } });
let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("DATABASE_URL", "postgresql://a:b@localhost:1/x");
  log = vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  log.mockRestore();
});

describe("a lost database connection", () => {
  it("while idle doesn't throw, and logs only its code", async () => {
    const { getPool } = await import("@/lib/server/db");
    getPool();
    expect(() => made.pool.emit("error", lost)).not.toThrow();
    expect(log.mock.calls).toEqual([["[StatCast] A database connection was lost (57P01)."]]);
  });

  it("in a transaction is thrown as it was, and its connection isn't used again", async () => {
    const { getPool, withTransaction } = await import("@/lib/server/db");
    getPool();
    const release = vi.fn();
    const client = Object.assign(new EventEmitter(), {
      release,
      query: vi.fn(async (text: string) => {
        if (text === "rollback") throw new Error("Client has encountered a connection error and is not queryable");
      }),
    });
    made.pool.connect.mockResolvedValue(client);
    await expect(
      withTransaction(async () => {
        client.emit("error", lost);
        throw lost;
      }),
    ).rejects.toBe(lost);
    expect(release).toHaveBeenCalledWith(true);
  });
});
