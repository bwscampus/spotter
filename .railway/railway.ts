import { defineRailway, github, image, postgres, preserve, project, service } from "railway/iac";

// Spotter's Railway project: one environment, production, deploying `main`
// once CI has passed on the commit (checkSuites, OPS-1). Applied with
// `railway config plan` / `apply` (docs/technical-design.md section 7).
//
// There is no staging environment (decided Oct 7): changes are tested by CI and
// locally, then go live from main. If one is ever added back, give it its own
// Postgres (OPS-5) and the lowest limits: half a vCPU, 512 MB, sleep when idle.
//
// Secrets are not here. They are set in Railway's dashboard, or by the
// database-security skill's cutover script for the database URLs, and listed
// below as preserve() so that applying this file keeps them instead of deleting
// them. A variable Railway holds but this file does not name is removed on apply.
export default defineRailway(() => {
  const db = postgres("Postgres", { region: "us-west2" });

  const app = service("spotter", {
    source: github("bwscampus/spotter", { branch: "main", checkSuites: true }),
    build: { builder: "RAILPACK", buildCommand: "npm run build" },
    start: "npm run start",
    healthcheck: "/api/health",
    healthcheckTimeout: 120,
    replicas: { "us-west2": 1 },
    // Production's address (Oct 8). Listed so applying this file keeps it.
    domains: ["thestatcast.com"],
    env: {
      NEXT_TELEMETRY_DISABLED: "1",
      // app_rw_login on the private host (DB-4, DB-6); the owner URL is for migrations only.
      DATABASE_URL: preserve(),
      MIGRATION_DATABASE_URL: preserve(),
      APP_DB_PASSWORD: preserve(),
      // Sign-in (Better Auth, Dec 1): the session-signing secret and Google's client.
      BETTER_AUTH_SECRET: preserve(),
      GOOGLE_CLIENT_ID: preserve(),
      GOOGLE_CLIENT_SECRET: preserve(),
      // The old Google button's browser copy of the client id: no longer read (Dec 1), kept so a rollback finds it.
      NEXT_PUBLIC_GOOGLE_CLIENT_ID: preserve(),
      DEEPGRAM_API_KEY: preserve(),
      // SENTRY_DSN is gone (Dec 6, OPS-6): nothing read it. Errors go to Railway's logs, and a monitor watches /api/health.
      // Every model call goes through OpenRouter (Oct 8): imports to Claude, live stats to Gemini.
      OPENROUTER_API_KEY: preserve(),
      // No longer read (Oct 8). Kept, not deleted, so rolling a deploy back still finds them.
      ANTHROPIC_API_KEY: preserve(),
      LIVE_STATS_PROVIDER: preserve(),
      // The sign-in link email through Resend, from EMAIL_FROM; APP_URL is Better Auth's base URL and the links' address.
      RESEND_API_KEY: preserve(),
      EMAIL_FROM: preserve(),
      APP_URL: preserve(),
      // Game-day emails (Dec 5): the cron's door, where replies go (the domain's inbox, never a personal one),
      // and the postal address the tips and season emails carry (CAN-SPAM). Contact also sends to EMAIL_REPLY_TO.
      CRON_SECRET: preserve(),
      EMAIL_REPLY_TO: preserve(),
      MAILING_ADDRESS: preserve(),
      // Who may open /admin/codes (Dec 7): comma-separated verified emails. Set in Railway, never in the repo.
      ADMIN_EMAILS: preserve(),
      // Who gets the daily "who signed up" email, after 6 AM Pacific (Dec 14). Unset means none is sent.
      DAILY_SIGNUPS_TO: preserve(),
      // Live stats from SIDEARM (Dec 29): who may use them, the key, its header, and another address for the feed.
      LIVE_STATS_ACCOUNTS: preserve(),
      SIDEARM_API_KEY: preserve(),
      SIDEARM_API_KEY_HEADER: preserve(),
      SIDEARM_API_BASE_URL: preserve(),
      // The Mac widget's door (Dec 18): GET /api/stats/today with "Authorization: Bearer <STATS_TOKEN>". Counts only.
      STATS_TOKEN: preserve(),
    },
  });

  // Every 10 minutes, posts to /api/cron/emails with the shared secret (app/api/cron/emails, lib/server/cronAuth.ts),
  // as testrun2's "game-emails" does. A container that runs one curl and exits: a tenth of a vCPU, 100 MB,
  // never restarted. Production's is its own service (Dec 14): "game-emails" already names testrun2's.
  // Its two variables point at the app's own, so they can't drift apart and no secret is copied.
  const emails = service("game-emails-production", {
    source: image("curlimages/curl:8.11.1"),
    deploy: {
      startCommand: `sh -c 'curl -fsS -m 300 -X POST -H "Authorization: Bearer $CRON_SECRET" "$APP_URL/api/cron/emails"'`,
      cronSchedule: "*/10 * * * *",
      restartPolicyType: "NEVER",
      limitOverride: { containers: { cpu: 0.1, memoryBytes: 100_000_000 } },
    },
    replicas: { "us-west2": 1 },
    env: { APP_URL: app.env.APP_URL, CRON_SECRET: app.env.CRON_SECRET },
  });

  return project("spotter", { resources: [db, app, emails] });
});
