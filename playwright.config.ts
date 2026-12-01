import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// =============================================================================
// End-to-end tests (docs/SPEC.md section 12): Chromium with a fake microphone
// that plays a recorded practice call, through the real Deepgram stream and the
// real matcher, checked by which cards go up.
//
// The fake microphone starts the file when the page opens the mic (Start
// listening) and plays it once (%noloop). See e2e/fixtures/README.md.
//
// DEEPGRAM_API_KEY is read from .env.local here only to know whether to run:
// the dev server reads its own copy, and nothing prints it. A value already
// in the environment wins over the file (process.loadEnvFile never
// overwrites one), which is how CI and a run against another database set
// DATABASE_URL.
// =============================================================================

if (existsSync(".env.local")) {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // An unreadable file is the same as none: the test says what is missing.
  }
}

export const PRACTICE_CALL = resolve("e2e/fixtures/practice-call.wav");
const PORT = Number(process.env.E2E_PORT ?? 3123);
const BASE_URL = `http://localhost:${PORT}`;

/** What the practice-call test needs; without all three it skips, and no server is started. */
export function missingForPracticeCall(): string[] {
  const missing: string[] = [];
  if (!existsSync(PRACTICE_CALL)) missing.push(`the recording ${PRACTICE_CALL} (e2e/fixtures/README.md)`);
  if (!process.env.DEEPGRAM_API_KEY?.trim()) missing.push("DEEPGRAM_API_KEY (in .env.local, or a CI secret)");
  if (!process.env.DATABASE_URL?.trim()) missing.push("DATABASE_URL (a migrated database, CLAUDE.md \"Local database\")");
  return missing;
}

export default defineConfig({
  testDir: "e2e",
  // One dev server, one Deepgram stream at a time.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 60_000 },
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
        // A laptop's screen: the live screen's BrowserCheck refuses phone-sized ones.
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
  // Started only when the test can run. It is ready when /api/health reaches the database.
  webServer:
    missingForPracticeCall().length > 0
      ? undefined
      : {
          // Next keeps a cache of its dev build on disk. Playwright stops the dev
          // server abruptly, so that cache can be left out of step with the
          // source, and the next run's pages then reload forever ("HMR hash
          // mismatch"). Starting from no cache costs a few seconds and can't go stale.
          command: `rm -rf .next/dev/cache && npx next dev -p ${PORT}`,
          url: `${BASE_URL}/api/health`,
          reuseExistingServer: false,
          timeout: 180_000,
          stdout: "ignore",
          stderr: "pipe",
          // No test may send a real email (the contact form, an invite). An
          // empty key here wins over the one in .env.local, so the server has
          // no email provider and only logs that an email would have gone.
          env: { RESEND_API_KEY: "" },
        },
});
