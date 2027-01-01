import { randomUUID } from "node:crypto";
import pg from "pg";
import type { BoothMessage } from "@/lib/booth/wire";
import { sslFor } from "@/scripts/ssl.mjs";
import { query } from "../db";

// =============================================================================
// The live relay between the laptops in one booth (SPEC, Booth Partner
// Invite; ported from the old relay, tag mvp-testrun2-final).
//
// Each laptop holds one server-sent events stream open
// (app/api/booth/[gameId]/events) and posts its own opens
// (app/api/booth/[gameId]/opens). A message is delivered at once to every
// stream this process holds for the game, and sent with pg_notify for any
// other process (Railway's deploy overlap runs two servers for a moment). One
// connection per process, its own and never one of the pool's, both LISTENs
// and NOTIFYs, and skips what it sent itself.
//
// Who's here: a person's first stream for a game says "joined"; their last
// one closing says "left" after a short wait, so a reload doesn't flicker.
// Each laptop also says whether its mic is on (app/api/booth/[gameId]/mic),
// held only while that person is here.
//
// PRIVACY: nothing here is stored. A NOTIFY payload is held by Postgres only
// until every listener has it, and carries player ids, the booth's own names
// and short ids of what was said (Jed, Jan 1), never its words. If LISTEN is down the relay still works inside this process, which on
// one server is every laptop.
// =============================================================================

const CHANNEL = "booth";
const LISTEN_RETRY_MS = [1_000, 5_000, 15_000, 60_000];
/** How long a closed stream waits for its laptop to come back before "left" is said. */
export const LEFT_AFTER_MS = 5_000;

type Send = (message: BoothMessage) => void;
interface Subscriber {
  userId: string;
  name: string;
  send: Send;
}

/** Where a message goes: everyone, one person, or everyone but one. */
export interface Route {
  to?: string;
  except?: string;
}

/**
 * The relay's state, one per process. Next.js loads this module more than
 * once (route handlers and server actions are bundled apart), so it lives on
 * globalThis: a Remove or End game from a server action reaches the streams a
 * route handler holds.
 */
interface BusState {
  /** Tells this process's own NOTIFYs apart from another's. */
  instance: string;
  games: Map<string, Set<Subscriber>>;
  /** Per game, the people here whose mic is on. */
  mics: Map<string, Set<string>>;
  listener: pg.Client | null;
  listening: boolean;
  ready: boolean;
  failures: number;
}
const BUS = Symbol.for("statcast.booth-bus");
const state: BusState = ((globalThis as { [BUS]?: BusState })[BUS] ??= {
  instance: randomUUID(),
  games: new Map(),
  mics: new Map(),
  listener: null,
  listening: false,
  ready: false,
  failures: 0,
});

function deliver(gameId: string, message: BoothMessage, route: Route): void {
  for (const subscriber of state.games.get(gameId) ?? []) {
    if (route.to !== undefined && subscriber.userId !== route.to) continue;
    if (route.except !== undefined && subscriber.userId === route.except) continue;
    try {
      subscriber.send(message);
    } catch {
      // A stream that just closed; its own cleanup takes it out.
    }
  }
}

/** The names of the people with a stream open for the game here, but one, and which of them have their mic on. */
export function here(gameId: string, except: string): { here: string[]; on: string[] } {
  const names = new Map<string, string>();
  for (const subscriber of state.games.get(gameId) ?? []) if (subscriber.userId !== except) names.set(subscriber.userId, subscriber.name);
  const mics = state.mics.get(gameId);
  return { here: [...names.values()], on: [...names].filter(([userId]) => mics?.has(userId)).map(([, name]) => name) };
}

const isHere = (gameId: string, userId: string) => [...(state.games.get(gameId) ?? [])].some((s) => s.userId === userId);

/** Sends a message to the booth, here and in every other process. Never throws. */
export function publish(gameId: string, message: BoothMessage, route: Route = {}): void {
  deliver(gameId, message, route);
  relay(gameId, message, route);
}

/** `mic`: whose mic it is, so each process keeps its own list right, and whether they're only leaving this one. */
function relay(gameId: string, message: BoothMessage, route: Route, mic?: MicOf): void {
  const payload = JSON.stringify({ i: state.instance, g: gameId, m: message, r: route, u: mic });
  // Postgres refuses a payload of 8000 bytes or more; a booth message is a few hundred.
  if (payload.length >= 7900) return;
  // Through the relay's own connection when it's up; else the pool's, so a
  // process with no stream open (a Remove on the other server during a
  // deploy) still reaches the laptops another process holds.
  const sent =
    state.listener && state.ready
      ? state.listener.query("select pg_notify($1, $2)", [CHANNEL, payload])
      : query("select pg_notify($1, $2)", [CHANNEL, payload]);
  sent.catch(() => {
    // The other processes miss this one; this process already has it.
  });
}

type MicOf = { id: string; leaving: boolean };

/** Notes a person's mic in this process's list. False when the list said so already. */
function noteMic(gameId: string, userId: string, on: boolean): boolean {
  const mics = state.mics.get(gameId) ?? new Set<string>();
  if (mics.has(userId) === on) return false;
  if (on) mics.add(userId);
  else mics.delete(userId);
  if (mics.size) state.mics.set(gameId, mics);
  else state.mics.delete(gameId);
  return true;
}

/**
 * Says a person's mic went on or off. The others hear it only when it changed: a laptop says it again on every new stream.
 * Each process decides that by its own list, so it's always relayed: during a deploy the "off" can reach one that never heard the "on".
 */
export function setMic(gameId: string, userId: string, name: string, on: boolean, leaving = false): void {
  const message: BoothMessage = { type: "mic", name, on };
  if (noteMic(gameId, userId, on)) deliver(gameId, message, { except: userId });
  relay(gameId, message, { except: userId }, { id: userId, leaving });
}

/** Opens a laptop's place in the booth. Returns how to leave it. */
export function subscribe(gameId: string, userId: string, name: string, send: Send): () => void {
  ensureListening();
  const arriving = !isHere(gameId, userId);
  const subscriber: Subscriber = { userId, name, send };
  let set = state.games.get(gameId);
  if (!set) state.games.set(gameId, (set = new Set()));
  set.add(subscriber);
  if (arriving) publish(gameId, { type: "joined", name }, { except: userId });
  return () => {
    const current = state.games.get(gameId);
    if (!current) return;
    current.delete(subscriber);
    if (current.size === 0) state.games.delete(gameId);
    setTimeout(() => {
      if (isHere(gameId, userId)) return;
      setMic(gameId, userId, name, false, true);
      publish(gameId, { type: "left", name });
    }, LEFT_AFTER_MS).unref?.();
  };
}

// -----------------------------------------------------------------------------
// One LISTEN connection per process, opened the first time a laptop connects.
// -----------------------------------------------------------------------------

function ensureListening(): void {
  if (state.listener || state.listening) return;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return;
  state.listening = true;
  const client = new pg.Client({ connectionString, ssl: sslFor(connectionString) });
  state.listener = client;
  const retry = () => {
    if (state.listener !== client) return;
    state.listener = null;
    state.listening = false;
    state.ready = false;
    client.removeAllListeners();
    client.end().catch(() => {});
    const wait = LISTEN_RETRY_MS[Math.min(state.failures, LISTEN_RETRY_MS.length - 1)];
    state.failures += 1;
    setTimeout(() => {
      if (state.games.size > 0) ensureListening();
    }, wait).unref?.();
  };
  client.on("error", retry);
  client.on("end", retry);
  client.on("notification", (note) => {
    if (note.channel !== CHANNEL || !note.payload) return;
    try {
      const { i, g, m, r, u } = JSON.parse(note.payload) as { i: string; g: string; m: BoothMessage; r: Route; u?: MicOf };
      if (i === state.instance || typeof g !== "string") return;
      // Someone who left the other process but is here hasn't turned their mic off.
      if (u && m.type === "mic" && ((u.leaving && isHere(g, u.id)) || !noteMic(g, u.id, m.on))) return;
      deliver(g, m, r ?? {});
    } catch {
      // Not one of ours.
    }
  });
  client
    .connect()
    .then(() => client.query(`listen ${CHANNEL}`))
    .then(() => {
      if (state.listener !== client) return;
      state.failures = 0;
      state.ready = true;
    })
    .catch(retry);
}

/** Test hook: forget every stream, and close the relay's own connection. */
export async function resetBoothBus(): Promise<void> {
  state.games.clear();
  state.mics.clear();
  const client = state.listener;
  state.listener = null;
  state.listening = false;
  state.ready = false;
  if (client) {
    client.removeAllListeners();
    await client.end().catch(() => {});
  }
}
