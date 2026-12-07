import { NO_STORE } from "./request";

// =============================================================================
// A small in-memory limiter for the two routes anyone may call without signing
// in: the Contact form and a visitor's analytics events. One Railway instance
// runs the app, so memory is enough (docs/DECISIONS.md, Dec 6); a restart
// forgets the counts, which only ever lets a few more through.
// =============================================================================

type Bucket = { count: number; resetAt: number };

// TUNING: how many requests one network may make, and in how long.
export const LIMITS = {
  /** Contact messages: 5 an hour (SPEC, Contact). */
  contact: { max: 5, windowMs: 60 * 60 * 1000 },
  /** Event batches from a visitor who isn't signed in (8 events each at most): a page sends one every few seconds at most. */
  visitorEvents: { max: 20, windowMs: 60 * 1000 },
  /** Card codes typed on /join: 10 tries an hour from one network (Jed, Dec 7). */
  joinCodes: { max: 10, windowMs: 60 * 60 * 1000 },
} as const;

export type LimitName = keyof typeof LIMITS;

/** Past this many tracked networks per limit, the oldest are forgotten. */
const MAX_KEYS = 10_000;

const buckets = new Map<LimitName, Map<string, Bucket>>();

/** True when this network may go ahead (and counts it); false when it has used its share. */
export function takeToken(limit: LimitName, key: string, now = Date.now()): boolean {
  const { max, windowMs } = LIMITS[limit];
  let map = buckets.get(limit);
  if (!map) buckets.set(limit, (map = new Map()));
  const bucket = map.get(key);
  if (!bucket || bucket.resetAt <= now) {
    if (map.size >= MAX_KEYS) {
      for (const [k, b] of map) if (b.resetAt <= now) map.delete(k);
      if (map.size >= MAX_KEYS) map.delete(map.keys().next().value as string);
    }
    map.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= max) return false;
  bucket.count += 1;
  return true;
}

/** For tests: forget every count. */
export function resetRateLimits(): void {
  buckets.clear();
}

export function tooManyRequests(error = "Too many tries. Wait a while and try again."): Response {
  return Response.json({ ok: false, code: "rate_limited", error }, { status: 429, headers: NO_STORE });
}
