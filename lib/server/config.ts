import { MIN_CRON_SECRET } from "./cronAuth";

// Production configuration is checked when the server starts (Production
// Standard API-10). A deploy with a missing or unsafe setting fails its health
// check and never goes live, instead of failing later in front of a user.

/** Variables every Railway environment must set. Grows as routes arrive. */
export const REQUIRED_ON_RAILWAY = [
  "DATABASE_URL",
  // Sign-in (Better Auth, lib/server/betterAuth.ts).
  "BETTER_AUTH_SECRET",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  // The sign-in link email (lib/server/email.ts).
  "RESEND_API_KEY",
  "EMAIL_FROM",
  "APP_URL",
  // The upload engine (lib/ai/openrouter.ts, app/api/uploads/read). Jed confirmed it's set on testrun2 (Dec 1).
  "OPENROUTER_API_KEY",
  // The game-day email job's door (app/api/cron/emails, Dec 6).
  "CRON_SECRET",
] as const;

/** Problems with this environment's configuration; empty when it is safe to serve. */
export function configProblems(env: Record<string, string | undefined>): string[] {
  // Off Railway (a laptop, CI) nothing is enforced.
  if (!env.RAILWAY_ENVIRONMENT_NAME) return [];

  const problems: string[] = [];
  for (const name of REQUIRED_ON_RAILWAY) {
    if (!env[name]?.trim()) problems.push(`${name} is not set`);
  }

  // Signs every session cookie and encrypts Google's tokens: long and random.
  if (env.BETTER_AUTH_SECRET && env.BETTER_AUTH_SECRET.trim().length < 32) problems.push("BETTER_AUTH_SECRET must be at least 32 characters");

  // Only Railway's scheduled service knows it: long and random (lib/server/cronAuth.ts).
  if (env.CRON_SECRET && env.CRON_SECRET.trim().length < MIN_CRON_SECRET) problems.push(`CRON_SECRET must be at least ${MIN_CRON_SECRET} characters`);

  // The Mac widget's token (app/api/stats/today, Dec 18). Optional: unset, the route answers 404. Set, it must be long and random.
  if (env.STATS_TOKEN && env.STATS_TOKEN.trim().length < MIN_CRON_SECRET) problems.push(`STATS_TOKEN must be at least ${MIN_CRON_SECRET} characters`);

  // Jed, Dec 1: sign-in emails come from an address on updates.thestatcast.com.
  if (env.EMAIL_FROM && !/@updates\.thestatcast\.com>?\s*$/i.test(env.EMAIL_FROM)) problems.push("EMAIL_FROM must be an address on updates.thestatcast.com");

  // Links in emails must not send anyone to a plain-http copy of the site.
  if (env.APP_URL && !/^https:\/\/[^/]+/.test(env.APP_URL)) problems.push("APP_URL must start with https://");

  if (env.DATABASE_URL) {
    let user = "";
    let host = "";
    try {
      const url = new URL(env.DATABASE_URL);
      user = decodeURIComponent(url.username);
      host = url.hostname;
    } catch {
      problems.push("DATABASE_URL is not a URL");
    }
    // DB-6: the app runs as the restricted role, never the owner.
    if (user && user !== "app_rw_login") problems.push("DATABASE_URL must connect as app_rw_login");
    // DB-4: app traffic stays on Railway's private network.
    if (host && !host.endsWith(".railway.internal")) problems.push("DATABASE_URL must use the private *.railway.internal host");
  }

  return problems;
}
