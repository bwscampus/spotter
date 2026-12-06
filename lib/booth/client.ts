import { readBoothMessage, type BoothMessage } from "./wire";

// =============================================================================
// This laptop's live connection to its booth (SPEC, Booth Partner Invite).
// One EventSource down (app/api/booth/[gameId]/events) and a POST up for the
// tiles this laptop opened (../opens), sent together after paint. It never
// touches a tile itself: the live screen opens what it hears.
//
// A dropped connection only means the other laptops' opens stop arriving for
// a moment; this laptop's own mic keeps working, and the browser reconnects
// on its own (or, after a refusal, this does, slower and slower). Nothing
// missed while it was down is replayed, so an old tile never pops up later.
//
// Never on the voice path (test/cardPathIsolation.test.ts): the live screen
// hands it ids after paint.
// =============================================================================

/** Waits before opening again after the browser gave up, then the last one over and over. */
export const RECONNECT_MS = [1_000, 2_000, 4_000, 8_000, 15_000];

export interface EventSourceLike {
  readonly readyState: number;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: string }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  close(): void;
}

/** The browser pieces this needs, so a test can run it without one. */
export interface LinkDeps {
  open(url: string): EventSourceLike;
  post(url: string, body: string): Promise<unknown>;
  setTimer(run: () => void, ms: number): unknown;
  clearTimer(timer: unknown): void;
}

const browserDeps = (): LinkDeps => ({
  open: (url) => new EventSource(url) as unknown as EventSourceLike,
  post: (url, body) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }),
  setTimer: (run, ms) => setTimeout(run, ms),
  clearTimer: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
});

/** EventSource.CLOSED: the browser won't try again by itself (a 404, a 401). */
const CLOSED = 2;

export interface BoothLink {
  /** Tells the other laptops about tiles this one opened. Sent together, once per tick. */
  send(playerIds: readonly string[]): void;
  /** Stops listening and sending, for good. */
  close(): void;
}

export function openBoothLink(gameId: string, onMessage: (message: BoothMessage) => void, deps: LinkDeps = browserDeps()): BoothLink {
  const base = `/api/booth/${encodeURIComponent(gameId)}`;
  let source: EventSourceLike | null = null;
  let timer: unknown = null;
  let failures = 0;
  let stopped = false;
  let queued: string[] = [];
  let flushing: unknown = null;

  const connect = () => {
    if (stopped) return;
    const opened = deps.open(`${base}/events`);
    source = opened;
    opened.onopen = () => {
      failures = 0;
    };
    opened.onmessage = (event) => {
      const message = readBoothMessage(event.data);
      if (!message) return;
      // Over: nothing more will come, and the browser mustn't reopen it.
      if (message.type === "ended" || message.type === "removed") {
        stopped = true;
        opened.close();
      }
      onMessage(message);
    };
    opened.onerror = () => {
      if (stopped || opened.readyState !== CLOSED) return;
      opened.close();
      const wait = RECONNECT_MS[Math.min(failures, RECONNECT_MS.length - 1)];
      failures += 1;
      timer = deps.setTimer(connect, wait);
    };
  };
  connect();

  return {
    send(playerIds) {
      if (stopped || playerIds.length === 0) return;
      queued.push(...playerIds);
      if (flushing !== null) return;
      flushing = deps.setTimer(() => {
        flushing = null;
        const ids = [...new Set(queued)].slice(-6);
        queued = [];
        if (stopped || ids.length === 0) return;
        void deps.post(`${base}/opens`, JSON.stringify({ playerIds: ids })).catch(() => undefined);
      }, 0);
    },
    close() {
      stopped = true;
      if (timer !== null) deps.clearTimer(timer);
      if (flushing !== null) deps.clearTimer(flushing);
      source?.close();
    },
  };
}

/**
 * The bottom bar's booth line from who else has a board open (Jed, Dec 6):
 * "Sam Ortiz joined: both mics on", "With Dana Reyes: both mics on" on a
 * partner's board once the host is here, or undefined when nobody is.
 */
export function hereLine(here: ReadonlyMap<string, number>, host?: string): { line: string; on: true } | undefined {
  const names = [...here.keys()];
  if (names.length === 0) return undefined;
  if (host && here.has(host)) return { line: `With ${host}: both mics on`, on: true };
  return { line: `${names.join(" and ")} joined: both mics on`, on: true };
}

/** How a tile's mark names who opened it: "Sam", or "your partner" when they gave no name. */
export function markName(name: string): string {
  const clean = name.trim();
  if (!clean || /^your /i.test(clean)) return clean ? clean.charAt(0).toLowerCase() + clean.slice(1) : "your partner";
  return clean.split(/\s+/)[0];
}
