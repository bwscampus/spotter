// =============================================================================
// Analytics in the browser: queue in memory, send in batches later.
//
// track() does no I/O. It filters the props, pushes one object onto an array,
// and at most arms a timer, so it is cheap anywhere. On the live board it still
// never runs on the voice path (TECH_RULES 1): call it after paint, like every
// other side effect there. test/cardPathIsolation.test.ts keeps it out.
//
// A batch leaves BATCH_DELAY_MS after the first event queued, when the browser
// is next idle, or straight away when the tab is hidden or closed, so leaving a
// page doesn't lose what it recorded. A batch that fails is dropped: nothing
// StatCast does waits on or retries analytics.
//
// Nothing is sent from a development machine. The server decides the rest
// (whether to keep events at all, which account, which build).
// =============================================================================

import { isBrowserEvent, isLocalHost, isUuid, sanitizeProps, type EventName, type EventProps, type WireBatch, type WireEvent } from "./events";

// TUNING: how events leave the browser.
/** How long the first event waits for company before its batch goes. */
export const BATCH_DELAY_MS = 5000;
/** Events per request. Small enough that a keepalive request stays well under 64 KB. */
export const MAX_BATCH_SIZE = 25;
/** Past this many unsent events, new ones are dropped rather than piling up. */
export const MAX_QUEUE = 200;
/** How long an idle callback may wait before it runs anyway. */
const IDLE_TIMEOUT_MS = 2000;

const ENDPOINT = "/api/events";
const SESSION_KEY = "statcast.visit";

/** What the queue needs from the outside world. The browser's are below; tests pass fakes. */
export type QueueDeps = {
  /** Sends one batch. Must not throw. keepalive is set when the page is going away. */
  send: (batch: WireBatch, options: { keepalive: boolean }) => void;
  delay: (fn: () => void, ms: number) => void;
  idle: (fn: () => void) => void;
  now: () => Date;
  sessionId: () => string;
  /** True on a development machine: every event is dropped. */
  isLocal: () => boolean;
};

export type EventQueue = {
  track: (name: EventName, props?: EventProps, gameId?: string | null) => void;
  /** Sends everything queued now. keepalive when the page is being hidden or closed. */
  flush: (options?: { keepalive?: boolean }) => void;
  pending: () => number;
};

export function createEventQueue(deps: QueueDeps): EventQueue {
  const queue: WireEvent[] = [];
  let armed = false;

  function flush(options: { keepalive?: boolean } = {}) {
    armed = false;
    while (queue.length > 0) {
      deps.send({ session_id: deps.sessionId(), events: queue.splice(0, MAX_BATCH_SIZE) }, { keepalive: options.keepalive === true });
    }
  }

  return {
    track(name, props = {}, gameId = null) {
      if (deps.isLocal() || !isBrowserEvent(name) || queue.length >= MAX_QUEUE) return;
      queue.push({ name, at: deps.now().toISOString(), game_id: isUuid(gameId) ? gameId : null, props: sanitizeProps(name, props) });
      if (armed) return;
      armed = true;
      deps.delay(() => deps.idle(() => flush()), BATCH_DELAY_MS);
    },
    flush,
    pending: () => queue.length,
  };
}

// The browser's queue, made on first use so importing this file on the server
// (or in a test) touches no window.
let browserQueue: EventQueue | null = null;

function queueForBrowser(): EventQueue | null {
  if (typeof window === "undefined") return null;
  if (browserQueue) return browserQueue;
  browserQueue = createEventQueue({
    send: sendBatch,
    delay: (fn, ms) => void window.setTimeout(fn, ms),
    idle: (fn) => {
      if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(() => fn(), { timeout: IDLE_TIMEOUT_MS });
      else window.setTimeout(fn, 0);
    },
    now: () => new Date(),
    sessionId: visitId,
    isLocal: () => isLocalHost(window.location.host) && !document.documentElement.hasAttribute("data-record-events"),
  });
  // A hidden tab may never come back, and a closed one certainly won't.
  const leave = () => browserQueue?.flush({ keepalive: true });
  window.addEventListener("pagehide", leave);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") leave();
  });
  return browserQueue;
}

/** Records one event. Safe anywhere in the browser; does nothing on the server. */
export function track(name: EventName, props?: EventProps, gameId?: string | null): void {
  try {
    queueForBrowser()?.track(name, props, gameId);
  } catch {
    // Analytics never interrupts an announcer.
  }
}

/** Sends what's queued now (tests, and a page about to navigate away by itself). */
export function flushEvents(): void {
  queueForBrowser()?.flush({ keepalive: true });
}

function sendBatch(batch: WireBatch, { keepalive }: { keepalive: boolean }) {
  if (batch.events.length === 0) return;
  try {
    void fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(batch),
      credentials: "same-origin",
      keepalive,
    }).catch(() => {});
  } catch {
    // Same: analytics never interrupts.
  }
}

/**
 * One random id per browser tab, so a sitting reads as a sequence and a visitor's
 * four events can be counted as one visit. sessionStorage is per tab, survives a
 * reload and is gone when the tab closes: no cookie, nothing that follows anyone.
 */
function visitId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (isUuid(existing)) return existing;
    const id = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, id);
    return id;
  } catch {
    return (fallbackVisitId ??= crypto.randomUUID());
  }
}
let fallbackVisitId: string | undefined;

/**
 * mic_prompt_result, read after the game: on the recap page, the browser's own
 * answer to "use your microphone?" for this site, granted or blocked, recorded
 * against the game. Nothing runs on the live page (TECH_RULES 1; Dec 6: a
 * permission watcher beside the live board upset the voice test). A prompt
 * closed without an answer, or never shown, reads as "ask" and isn't recorded.
 * Once per game in this browser: reopening or reloading a recap records nothing more.
 */
export function recordMicAnswer(gameId: string): void {
  try {
    if (!isUuid(gameId) || micAnswered().includes(gameId)) return;
    void navigator.permissions
      ?.query({ name: "microphone" as PermissionName })
      .then((status) => {
        if (status.state === "prompt") return;
        rememberMicAnswered(gameId);
        track("mic_prompt_result", { result: status.state === "granted" ? "granted" : "blocked" }, gameId);
      })
      .catch(() => undefined);
  } catch {
    // A browser without the Permissions API: nothing to read.
  }
}

/** The games whose mic answer this browser already sent (newest last). Delete my account clears it with the other statcast.* keys. */
const MIC_KEY = "statcast.micAnswered";
const MIC_KEEP = 50;

export function micAnswered(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(MIC_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isUuid) : [];
  } catch {
    return [];
  }
}

function rememberMicAnswered(gameId: string): void {
  try {
    localStorage.setItem(MIC_KEY, JSON.stringify([...micAnswered().filter((id) => id !== gameId), gameId].slice(-MIC_KEEP)));
  } catch {
    // Storage blocked: it may be sent again on a later visit, which the funnel's distinct counts absorb.
  }
}
