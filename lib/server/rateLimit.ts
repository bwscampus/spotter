import { NO_STORE } from "./request";

// In-memory token buckets (Production Standard AUTH-3, API4), from papaspuzzles.
// Enough for one Railway replica; they reset on deploy and are not shared across
// replicas (docs/SECURITY-GAPS.md). Memory is bounded: idle buckets are swept and
// the table never grows past MAX_BUCKETS.

/** Every limit in one place. `per` is the window in milliseconds. */
export const RATE_LIMITS = {
  // Credential endpoint, keyed by client IP.
  googleSignIn: { limit: 10, per: 60_000 },
  // Email and password (AUTH-3, AUTH-7). Keyed by client IP, and the ones that
  // name an address by that address too, so neither one network nor many
  // networks can hammer one account or one inbox. An address bucket refuses the
  // same way whether or not the account exists.
  passwordSignInIp: { limit: 20, per: 15 * 60_000 },
  passwordSignInEmail: { limit: 10, per: 15 * 60_000 },
  signUpIp: { limit: 5, per: 60 * 60_000 },
  // At most this many "you already have an account" emails to one inbox; past
  // it sign-up still answers the same, it just sends nothing.
  signUpNoticeEmail: { limit: 2, per: 60 * 60_000 },
  forgotPasswordIp: { limit: 10, per: 60 * 60_000 },
  forgotPasswordEmail: { limit: 3, per: 60 * 60_000 },
  resetPasswordIp: { limit: 10, per: 15 * 60_000 },
  verifyEmailIp: { limit: 20, per: 60 * 60_000 },
  resendVerificationIp: { limit: 10, per: 60 * 60_000 },
  resendVerificationEmail: { limit: 3, per: 60 * 60_000 },
  // Deleting a password account checks the password (AUTH-5): limited so a
  // session left open cannot be used to guess it, nor to tie up scrypt.
  deleteAccountUser: { limit: 5, per: 15 * 60_000 },
  deleteAccountIp: { limit: 20, per: 15 * 60_000 },
  // Draft games (Nov 3): no cap on how many an account keeps, but a script cannot make thousands an hour.
  createDraftUser: { limit: 60, per: 60 * 60_000 },
  // Booth partners (Nov 15). A wrong join code costs a token, by account and
  // by network, so 31^4 codes cannot be walked; a right one costs nothing.
  boothCodeUser: { limit: 10, per: 15 * 60_000 },
  boothCodeIp: { limit: 30, per: 15 * 60_000 },
  // Joining by a link (an unguessable token), opening the live connection,
  // and the card events a laptop relays: generous, so no real game meets them.
  boothJoinUser: { limit: 30, per: 60 * 60_000 },
  boothConnectUser: { limit: 120, per: 10 * 60_000 },
  boothCardsUser: { limit: 600, per: 10 * 60_000 },
  // A saved-partner invite sends an email: a few a day, so it is no way to mail strangers.
  boothPartnerInviteUser: { limit: 10, per: 24 * 60 * 60_000 },
  // The website's contact form (build phase 3): open to anyone, and every
  // message is an email to us, so a handful an hour from one network.
  contactIp: { limit: 5, per: 60 * 60_000 },
  // Paid routes are limited by the spend ledger in the database instead
  // (public.usage_begin through lib/server/usage.ts), shared by every replica.
} as const;

export type RateLimitName = keyof typeof RATE_LIMITS;

type Bucket = { tokens: number; updatedAt: number };

const MAX_BUCKETS = 10_000;
const SWEEP_EVERY = 1000;
/** Where a flood is evicted down to: room for a tenth of the table before the next sweep. */
const EVICT_TO = Math.floor(MAX_BUCKETS * 0.9);
const buckets = new Map<string, Bucket>();
let opsSinceSweep = 0;

function sweep(now: number) {
  for (const [key, bucket] of buckets) {
    const [name] = key.split(":", 1) as [RateLimitName];
    if (now - bucket.updatedAt > (RATE_LIMITS[name]?.per ?? 0)) buckets.delete(key);
  }
}

/** Takes one token for `subject` (an IP or a user id). False when the bucket is empty. */
export function takeToken(name: RateLimitName, subject: string, now = Date.now()): boolean {
  const { limit, per } = RATE_LIMITS[name];
  if (++opsSinceSweep >= SWEEP_EVERY || buckets.size >= MAX_BUCKETS) {
    opsSinceSweep = 0;
    sweep(now);
    // Still full after a sweep means a flood of distinct keys: drop the oldest
    // down to EVICT_TO, so the next calls do not each sweep the whole table again.
    if (buckets.size >= MAX_BUCKETS) {
      for (const key of buckets.keys()) {
        if (buckets.size <= EVICT_TO) break;
        buckets.delete(key);
      }
    }
  }

  const key = `${name}:${subject}`;
  const bucket = buckets.get(key) ?? { tokens: limit, updatedAt: now };
  bucket.tokens = Math.min(limit, bucket.tokens + ((now - bucket.updatedAt) * limit) / per);
  bucket.updatedAt = now;
  // Re-insert so Map order tracks recency for the eviction above.
  buckets.delete(key);
  buckets.set(key, bucket);
  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  return true;
}

/**
 * Whether `subject` has a token left, without taking one: for a limit that
 * only a failure spends (a wrong join code), checked before the attempt.
 */
export function hasToken(name: RateLimitName, subject: string, now = Date.now()): boolean {
  const { limit, per } = RATE_LIMITS[name];
  const bucket = buckets.get(`${name}:${subject}`);
  if (!bucket) return true;
  return Math.min(limit, bucket.tokens + ((now - bucket.updatedAt) * limit) / per) >= 1;
}

export function tooManyRequests(): Response {
  return Response.json(
    { code: "rate_limited", error: "Too many tries. Wait a moment and try again." },
    { status: 429, headers: { ...NO_STORE, "Retry-After": "60" } },
  );
}

/** Test hook. */
export function resetRateLimits(): void {
  buckets.clear();
  opsSinceSweep = 0;
}
