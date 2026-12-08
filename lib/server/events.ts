import { after } from "next/server";
import type { EventName, EventProps } from "@/lib/analytics/events";
import type { TallySnapshot } from "@/lib/recap/tally";
import { eventEnv, record, recordGameEnded, recordGameStarted } from "./repo/events";

// =============================================================================
// Recording from routes, server actions and pages: after the response has gone
// (Next's after()), so an event never slows or fails what the announcer did.
// Nothing is scheduled where no events are kept (a laptop, the unit tests), and
// outside a request (a script) it simply runs without waiting.
// =============================================================================

function later(work: () => Promise<void>): void {
  if (!eventEnv()) return;
  try {
    after(work);
  } catch {
    void work();
  }
}

export function recordLater(ownerId: string | null, name: EventName, props: EventProps = {}, gameId: string | null = null): void {
  later(() => record(ownerId, name, props, { gameId }));
}

export function recordGameStartedLater(ownerId: string, gameId: string, how: "scheduled" | "spot"): void {
  later(() => recordGameStarted(ownerId, gameId, how));
}

export function recordGameEndedLater(ownerId: string, gameId: string, tally: TallySnapshot | null): void {
  const sum = (key: "opened" | "tapped" | "closedFast") => tally?.players.reduce((total, p) => total + p[key], 0) ?? 0;
  const counts = tally ? { tiles: tally.tiles, voice: sum("opened"), tap: sum("tapped"), closedFast: sum("closedFast") } : null;
  later(() => recordGameEnded(ownerId, gameId, counts));
}
