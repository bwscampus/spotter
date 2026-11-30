import { describe, expect, it } from "vitest";
import type { ConnectionEventKind } from "@/lib/game/connectionWatch";
import { toReplayFile, type ConnectionRecord } from "@/lib/log/records";

// =============================================================================
// The connection record (Part 6, Oct 4): every event lands in the browser log
// and in the .json a replay reads. Made-up names only.
// =============================================================================

const START = 1_800_000_000_000;
const MINUTE = 60_000;

function connection(at: number, event: ConnectionEventKind, extra: Partial<ConnectionRecord> = {}): ConnectionRecord {
  return { kind: "connection", gameId: "game-1", at, event, ...extra };
}

const LOG = [
  { kind: "game", gameId: "game-1", at: START, snapshot: { home: { name: "Northfield" }, away: { name: "Westmere" }, statsRoster: [] } },
  { kind: "utterance", gameId: "game-1", at: START + 1_000, connectionId: 1, text: "vexley up the middle", offsetMs: 0 },
  connection(START + 3_000, "socket_closed", { code: 1006 }),
  connection(START + 13_000, "alarm_on", { reason: "socket_closed" }),
  connection(START + 13_000, "reconnect", { attempt: 1, reason: "socket_closed" }),
  { kind: "utterance", gameId: "game-1", at: START + 25 * MINUTE, connectionId: 2, text: "pruett makes the catch", offsetMs: 25 * MINUTE },
  connection(START + 25 * MINUTE, "alarm_off"),
];

describe("the connection record", () => {
  it("carries connection records in the .json a replay reads", () => {
    const file = toReplayFile("game-1", LOG as never, new Date(START));
    expect(file.records.filter((record) => record.kind === "connection")).toHaveLength(4);
  });
});
