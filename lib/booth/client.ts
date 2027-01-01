import { inSentence } from "./names";
import { MAX_SAID, readBoothMessage, type BoothMessage } from "./wire";

// =============================================================================
// This laptop's live connection to its booth (SPEC, Booth Partner Invite).
// One EventSource down (app/api/booth/[gameId]/events), and three POSTs up: the
// tiles this laptop opened (../opens), sent together after paint, whether its
// mic is on (../mic), and the short ids of what was said (../said). It never
// touches a tile itself: the live screen opens what it hears.
//
// A dropped connection only means the other laptops' opens stop arriving for
// a moment; this laptop's own mic keeps working, and the browser reconnects
// on its own (or, after a refusal, this does, slower and slower). Nothing
// missed while it was down is replayed, so an old tile never pops up later.
// What was said is different: each new connection asks the other laptops for
// their list (Jed, Jan 1), because the server keeps none.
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

/** A POST that hangs this long (bad wifi) has failed, so what was said is sent again. */
const POST_MS = 5_000;

const browserDeps = (): LinkDeps => ({
  open: (url) => new EventSource(url) as unknown as EventSourceLike,
  post: (url, body) => fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true, signal: AbortSignal.timeout(POST_MS) }),
  setTimer: (run, ms) => setTimeout(run, ms),
  clearTimer: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
});

/** Waits before sending what was said again, when it didn't get through. After that, the next connection's list has it. */
const RESEND_MS = [1_000, 4_000];

/** EventSource.CLOSED: the browser won't try again by itself (a 404, a 401). */
const CLOSED = 2;

export interface BoothLink {
  /** Tells the other laptops about tiles this one opened. Sent together, once per tick. */
  send(playerIds: readonly string[]): void;
  /** Tells them whether this laptop's mic is on: when it changes, and again whenever the connection opens. */
  mic(on: boolean): void;
  /** Tells them what was said, by short id. `past`: the whole list so far. `ask`: and send yours. */
  said(ids: readonly string[], how?: { past?: boolean; ask?: boolean }): void;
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
  let micOn = false;
  let opened = false;
  const sayMic = () => void deps.post(`${base}/mic`, JSON.stringify({ on: micOn })).catch(() => undefined);

  const resends = new Set<unknown>();
  const saySaid = (ids: readonly string[], past: boolean, ask: boolean, tries = 0) => {
    const again = () => {
      if (stopped || tries >= RESEND_MS.length) return;
      const timer = deps.setTimer(() => {
        resends.delete(timer);
        // Late now: it's history, and may have been clicked back over there.
        if (!stopped) saySaid(ids, true, ask, tries + 1);
      }, RESEND_MS[tries]);
      resends.add(timer);
    };
    deps.post(`${base}/said`, JSON.stringify({ ids, past, ask })).then((res) => {
      if ((res as { ok?: boolean } | undefined)?.ok === false) again();
    }, again);
  };

  const connect = () => {
    if (stopped) return;
    const stream = deps.open(`${base}/events`);
    source = stream;
    stream.onopen = () => {
      failures = 0;
      opened = true;
      // The server may be a new one, or remember a mic from before a reload.
      sayMic();
    };
    stream.onmessage = (event) => {
      const message = readBoothMessage(event.data);
      if (!message) return;
      // Over: nothing more will come, and the browser mustn't reopen it.
      if (message.type === "ended" || message.type === "removed") {
        stopped = true;
        stream.close();
      }
      onMessage(message);
    };
    stream.onerror = () => {
      if (stopped || stream.readyState !== CLOSED) return;
      stream.close();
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
    mic(on) {
      if (stopped || on === micOn) return;
      micOn = on;
      // Not connected yet: the connection says it as it opens.
      if (opened) sayMic();
    },
    said(ids, { past = false, ask = false } = {}) {
      if (stopped || (ids.length === 0 && !ask)) return;
      saySaid([...new Set(ids)].slice(-MAX_SAID), past, ask);
    },
    close() {
      stopped = true;
      for (const timer of resends) deps.clearTimer(timer);
      if (timer !== null) deps.clearTimer(timer);
      if (flushing !== null) deps.clearTimer(flushing);
      source?.close();
    },
  };
}

/** Who else has a board open, by name, and how many of them have their mic on (two people can share a name). */
export type Here = Map<string, { count: number; on: number }>;

/** `here` after a message about who's in the booth. Any other message changes nothing. */
export function nowHere(here: Here, message: BoothMessage): Here {
  const next: Here = message.type === "hello" ? new Map() : new Map(here);
  const change = (name: string, count: number, on: number) => {
    const was = next.get(name) ?? { count: 0, on: 0 };
    const now = Math.max(0, was.count + count);
    if (now === 0) next.delete(name);
    else next.set(name, { count: now, on: Math.min(now, Math.max(0, was.on + on)) });
  };
  if (message.type === "hello") {
    for (const name of message.here) change(name, 1, 0);
    for (const name of message.on) change(name, 0, 1);
  } else if (message.type === "joined") change(message.name, 1, 0);
  else if (message.type === "left") change(message.name, -1, 0);
  else if (message.type === "mic") change(message.name, 0, message.on ? 1 : -1);
  return next;
}

/** One person in the bottom bar: "Sam Ortiz joined, mic on". `on`: their mic. */
export type BoothLine = { line: string; on: boolean };

/**
 * The bottom bar's booth lines, one a person, each with what their mic is
 * really doing (Jed, Dec 6 and 30): "Sam Ortiz joined, mic on", and "With Dana
 * Reyes, mic off" for the host on a partner's board. Empty when nobody's here.
 */
export function boothLines(here: Here, host?: string): BoothLine[] {
  const people = [...here].map(([name, { on }]) => ({ name, on: on > 0 }));
  people.sort((a, b) => Number(b.name === host) - Number(a.name === host));
  return people.map(({ name, on }) => ({ line: `${name === host ? `With ${inSentence(name)}` : `${name} joined`}, mic ${on ? "on" : "off"}`, on }));
}

/** How a tile's mark names who opened it: "Sam", or "your partner" when they gave no name. */
export function markName(name: string): string {
  const clean = name.trim();
  if (!clean || /^your /i.test(clean)) return clean ? clean.charAt(0).toLowerCase() + clean.slice(1) : "your partner";
  return clean.split(/\s+/)[0];
}
