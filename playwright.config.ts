import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// =============================================================================
// Browser tests: Chromium with a fake microphone. When a test opens the mic,
// Chromium plays the recorded practice call (e2e/fixtures/README.md) once, so a
// later test can run it through the real Deepgram stream and the real matcher.
//
// The dev server reads .env.local itself; this file never opens it. A test that
// needs DATABASE_URL or DEEPGRAM_API_KEY reads it from the environment and
// skips, saying why, when it is missing.
// =============================================================================

export const PRACTICE_CALL = resolve("e2e/fixtures/practice-call.wav");

/**
 * Jed's practice calls (Phase 5, Dec 3), each played through the fake mic by
 * e2e/voice.spec.ts. Chromium takes one fake-mic file per launch, so each is
 * its own project. Each plays in real time, so on CI they run side by side.
 */
export const RECORDINGS = {
  clean: resolve("e2e/fixtures/basketball-call.wav"),
  crowd: resolve("e2e/fixtures/crowd-call.wav"),
  silences: resolve("e2e/fixtures/silences-call.wav"),
} as const;

const fakeMic = (file: string) => ({
  ...devices["Desktop Chrome"],
  viewport: { width: 1440, height: 900 },
  permissions: ["microphone"],
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      `--use-file-for-fake-audio-capture=${file}%noloop`,
      "--autoplay-policy=no-user-gesture-required",
    ],
  },
});
/** Where the test server writes each sign-in link instead of emailing it (lib/server/email.ts). */
export const EMAIL_OUTBOX = resolve("test-results/email-outbox.jsonl");
/** The email job's door for the test server (app/api/cron/emails). Made up; never a real one. */
export const E2E_CRON_SECRET = "e2e-only-cron-secret-not-used-anywhere-else-0123456789";
const PORT = Number(process.env.E2E_PORT ?? 3123);
const BASE_URL = `http://localhost:${PORT}`;

/** Live stats (e2e/liveStats.spec.ts): the made-up account that has them, and the port its stand-in feed answers on. */
export const LIVE_STATS_ACCOUNT = "live-stats@example.com";
export const FEED_PORT = PORT + 1000;

export default defineConfig({
  testDir: "e2e",
  // One at a time on a laptop (the local PGlite answers one connection at a
  // time: docs/DEV_NOTES.md). On CI, the voice projects run beside the rest.
  workers: process.env.CI ? 4 : 1,
  fullyParallel: false,
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: /voice\.spec\.ts/,
      workers: 1,
      use: fakeMic(PRACTICE_CALL),
    },
    ...Object.entries(RECORDINGS).map(([recording, file]) => ({
      name: `voice-${recording}`,
      testMatch: /voice\.spec\.ts/,
      workers: 1,
      metadata: { recording },
      use: fakeMic(file),
    })),
  ],
  webServer: {
    // Next keeps a cache of its dev build on disk. Playwright stops the dev
    // server abruptly, so that cache can fall out of step with the source and
    // the next run's pages reload forever ("HMR hash mismatch"). Start clean.
    command: `rm -rf .next/dev/cache && npx next dev -p ${PORT}`,
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: "ignore",
    stderr: "pipe",
    // No test may send a real email. An empty key here wins over the one in
    // .env.local, so the server has no email provider; sign-in links go to
    // EMAIL_OUTBOX for the tests to open (e2e/helpers.ts, signIn).
    // APP_URL is the test server itself, so Better Auth trusts its origin.
    // CRON_SECRET lets e2e/emails.spec.ts run the email job.
    // EMAIL_REPLY_TO is a made-up inbox for Contact and the Reply-To lines (outbox only).
    // ADMIN_EMAILS is the one made-up admin of /admin/codes (e2e/founding.spec.ts).
    // RECORD_EVENTS records analytics from localhost, so every flow runs with recording on
    // and e2e/launch.spec.ts can read the rows back (lib/server/repo/events.ts).
    env: {
      RESEND_API_KEY: "",
      EMAIL_OUTBOX,
      APP_URL: BASE_URL,
      CRON_SECRET: E2E_CRON_SECRET,
      RECORD_EVENTS: "1",
      EMAIL_REPLY_TO: "inbox@example.com",
      ADMIN_EMAILS: "founding-admin@example.com",
      LIVE_STATS_ACCOUNTS: LIVE_STATS_ACCOUNT,
      SIDEARM_API_BASE_URL: `http://127.0.0.1:${FEED_PORT}`,
    },
  },
});
