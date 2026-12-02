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
/** Where the test server writes each sign-in link instead of emailing it (lib/server/email.ts). */
export const EMAIL_OUTBOX = resolve("test-results/email-outbox.jsonl");
const PORT = Number(process.env.E2E_PORT ?? 3123);
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "e2e",
  workers: 1,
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
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        permissions: ["microphone"],
        launchOptions: {
          args: [
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
            `--use-file-for-fake-audio-capture=${PRACTICE_CALL}%noloop`,
            "--autoplay-policy=no-user-gesture-required",
          ],
        },
      },
    },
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
    env: { RESEND_API_KEY: "", EMAIL_OUTBOX, APP_URL: BASE_URL },
  },
});
