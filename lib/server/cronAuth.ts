import { createHash, timingSafeEqual } from "node:crypto";

// The email job's door (POST /api/cron/emails): only Railway's scheduled
// service, which sends "Authorization: Bearer <CRON_SECRET>". No secret set
// means the door is shut. Both sides are hashed first, so the comparison takes
// the same time whatever the length. Server only.

/** TUNING: a CRON_SECRET shorter than this is refused (config.ts says so at startup too). */
export const MIN_CRON_SECRET = 32;

const digest = (value: string) => createHash("sha256").update(value).digest();

export function isCronRequest(authorization: string | null, secret: string | undefined): boolean {
  const expected = secret?.trim();
  if (!expected || expected.length < MIN_CRON_SECRET || !authorization) return false;
  const match = /^Bearer\s+(.+)$/.exec(authorization.trim());
  if (!match) return false;
  return timingSafeEqual(digest(match[1]), digest(expected));
}
