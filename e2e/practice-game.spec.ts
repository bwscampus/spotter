import { createHash, randomBytes, randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import pg from "pg";
import { spokenForms } from "@/lib/rosters/spokenForms";
import { sslFor } from "@/scripts/ssl.mjs";
import { missingForPracticeCall } from "../playwright.config";
import { AWAY, EXPECTED, HOME, type PracticeTeam } from "./practice-roster";

// =============================================================================
// The smoke test (docs/SPEC.md section 12): a game set up with two made-up
// rosters, listening started, and the practice call played into a fake
// microphone. The right player cards must go up: the real Deepgram stream,
// the real matcher, the real card writes.
//
// The account is made straight in the database, verified and past "About
// you", because sign-up would send an email and an unconfirmed account gets
// no Deepgram token. The teams are saved through the app's own PUT
// /api/rosters, and the game is set up and started through the screens.
// Everything the test made is deleted at the end (the account cascades).
// =============================================================================

const missing = missingForPracticeCall();
test.skip(missing.length > 0, `Skipped: the practice-call test needs ${missing.join(", ")}.`);

const SESSION_COOKIE = "__Host-spotter_session";

let db: pg.Client;
let userId = "";
let token = "";

test.beforeAll(async () => {
  const url = process.env.DATABASE_URL!;
  db = new pg.Client({ connectionString: url, ssl: sslFor(url) });
  await db.connect();
  const run = randomUUID();
  const user = await db.query<{ id: string }>(
    `insert into users (google_sub, email, name, approved, email_verified_at, onboarded_at)
     values ($1, $2, 'E2E practice', true, now(), now()) returning id`,
    [`e2e-${run}`, `e2e-${run}@example.test`],
  );
  userId = user.rows[0].id;
  token = randomBytes(32).toString("base64url");
  await db.query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + interval '1 hour')", [
    createHash("sha256").update(token).digest("hex"),
    userId,
  ]);
});

test.afterAll(async () => {
  if (userId) await db.query("delete from users where id = $1", [userId]);
  await db?.end();
});

/** Saves one team the way the team page does, and returns its id. */
async function saveTeam(request: APIRequestContext, baseURL: string, team: PracticeTeam): Promise<string> {
  const response = await request.put("/api/rosters", {
    headers: { origin: baseURL },
    data: {
      p_roster: { school: team.school, mascot: team.mascot, sport: "football", gender: "boys", level: "varsity", season: "2026", primary_color: null },
      p_players: team.players.map((player) => ({
        jersey: player.jersey,
        first_name: player.first_name,
        last_name: player.last_name,
        position: player.position,
        grade: null,
        height: null,
        weight: null,
        pronunciations: [],
        spoken_forms: spokenForms(player.last_name),
        heard_as: [],
        spot_mode: "normal",
      })),
    },
  });
  expect(response.status(), await response.text()).toBe(200);
  const body = (await response.json()) as { id: string };
  return body.id;
}

/** The surname on a shown card, by size. */
function shownNames(page: Page, size: "hero" | "small") {
  return page.locator(`[data-testid="spotted-names"] article[data-card="card"][data-size="${size}"]:not([hidden]) [data-card="plain"]`);
}

test("a practice call puts up the cards of the players it names", async ({ page, context, baseURL }) => {
  // Chromium refuses a Secure cookie set by URL on http://localhost ("Invalid cookie fields"), and takes it by domain and path.
  await context.addCookies([
    { name: SESSION_COOKIE, value: token, domain: new URL(baseURL!).hostname, path: "/", secure: true, httpOnly: true, sameSite: "Lax" },
  ]);

  const awayId = await saveTeam(page.request, baseURL!, AWAY);
  const homeId = await saveTeam(page.request, baseURL!, HOME);

  // Setup opens with both teams picked, and Start waits until the game has loaded.
  await page.goto(`/games/new?away=${awayId}&home=${homeId}`);
  const start = page.getByRole("button", { name: "Start", exact: true });
  await expect(start).toBeEnabled();
  await start.click();

  await page.waitForURL("**/live");
  await expect(page.getByTestId("first-card-hint")).toBeVisible();
  const listen = page.getByRole("switch", { name: /Start listening/ });
  await expect(listen).toBeEnabled();
  // The fake microphone starts the recording when the mic opens, with three
  // seconds of silence first, for the socket to connect.
  await listen.click();
  await expect(page.getByRole("switch", { name: /Stop listening/ })).toBeVisible();

  // "Castellano", then "Whitford", then "number fourteen": the newest is the
  // hero, the two before sit under it, newest first.
  await expect(shownNames(page, "hero")).toHaveText(EXPECTED.hero, { timeout: 90_000 });
  await expect(shownNames(page, "small")).toHaveText([...EXPECTED.older]);
  // Nobody the call never named.
  for (const player of [...AWAY.players, ...HOME.players]) {
    if (player.last_name === EXPECTED.hero || (EXPECTED.older as readonly string[]).includes(player.last_name)) continue;
    await expect(page.locator('[data-testid="spotted-names"]')).not.toContainText(player.last_name);
  }
  await page.screenshot({ path: "test-results/practice-call-cards.png" });
});
