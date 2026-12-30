import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { NO_DATABASE, fakeDeepgram, hasDatabase, sideScroll, signIn, smallText, testEmail, upcomingPractice, openTile } from "./helpers";

// The live screen (Phase 5, Jed, Dec 3), on the made-up practice teams:
// Start game makes the game live, the first basketball game asks which board,
// a tap opens a tile and Esc closes it, Full screen comes and goes with the
// board still working, the screen is kept awake, and End game asks once, then
// shows the post-game page with what the board counted (Jed, Dec 5: tiles
// shown, the names missed, Fix pronunciation, the final score) and moves the
// game to Completed, whose row opens the recap again. Every school and player
// is made up.

const ZONE = "America/Chicago";
// The practice game, moved two weeks ahead so it is always still to come.
const practice = upcomingPractice(data, ZONE);
/** components/live/Frame.tsx, SCREEN_MAY_SLEEP. */
const SCREEN_MAY_SLEEP = "This browser can't keep the screen awake. Set your computer to never sleep during the game.";
test.use({ timezoneId: ZONE, viewport: { width: 1280, height: 800 } });

async function seed(email: string): Promise<{ teams: Record<string, string>; gameId: string }> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const {
      rows: [{ id }],
    } = await db.query("select id from users where email = $1", [email]);
    return await seedPractice(db, id, practice.data, { timeZone: ZONE });
  } finally {
    await db.end();
  }
}

/** How a player's name is said, as saved on the team. */
async function pronunciationOf(teamId: string, last: string): Promise<string[]> {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query("select pronunciations from roster_players where roster_id = $1 and last_name = $2", [teamId, last]);
    return rows[0]?.pronunciations ?? [];
  } finally {
    await db.end();
  }
}

/** Counts screen wake lock requests, in a browser that may not offer them headless. */
async function stubWakeLock(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { wakeLocks: number };
    w.wakeLocks = 0;
    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: {
        request: async () => {
          w.wakeLocks += 1;
          return Object.assign(new EventTarget(), { released: false, type: "screen", release: async () => undefined });
        },
      },
    });
  });
}

test.describe("Live screen", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("starts on the board with no picker, opens tiles by tap, switches to Rows, and ends", async ({ page }) => {
    test.setTimeout(120_000);
    await stubWakeLock(page);
    const email = await signIn(page, testEmail("live"));
    const { teams, gameId } = await seed(email);

    // The scheduled practice game starts before its day too, once asked (Jed, Dec 30).
    await page.goto(`/games/start?game=${gameId}`);
    await expect(page.getByText(/^This game is .+\. Start it now\?$/)).toBeVisible();
    await page.getByRole("button", { name: "Start it now" }).click();
    await expect(page).toHaveURL(new RegExp(`/games/${gameId}/live$`));
    // Scheduled again, for its own day (starting it early moved it to today), so it's the next game after this one's recap.
    const undo = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await undo.connect();
    await undo
      .query(
        "update called_games set status = 'draft', started_at = null, starts_at = now() + interval '14 days', game_date = current_date + 14 where id = $1",
        [gameId],
      )
      .finally(() => undo.end());

    // The same two teams started from Create Game: a new live game, straight on the board in Boxes, with no board of their own to pick (Jed, Dec 22).
    await page.goto(`/games/start?home=${teams.falcons}&away=${teams.comets}`);
    await expect(page).toHaveURL(/\/games\/[0-9a-f-]+\/live$/);
    const liveUrl = page.url();
    await expect(page.locator("[data-live-board] [data-view=boxes]").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pick your basketball board" })).toHaveCount(0);

    // Everything there at once, at a laptop size: no side scroll, no small text, nothing moving.
    const board = page.locator("[data-live-board]");
    await expect(page.getByRole("button", { name: "Turn on mic" })).toBeVisible();
    await expect(page.getByText("Not listening")).toBeVisible();
    await expect(page.getByText("Turn on the mic, and the names it hears open their tiles.")).toBeVisible();
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    expect(await smallText(page)).toEqual([]);
    const moving = await board.evaluate(
      (root) =>
        [root, ...root.querySelectorAll("*")].filter((el) => {
          const s = getComputedStyle(el);
          return (s.animationName !== "none" && s.animationDuration !== "0s") || s.transitionDuration.split(",").some((d) => parseFloat(d) > 0);
        }).length,
    );
    expect(moving).toBe(0);
    expect(await page.evaluate(() => (window as unknown as { wakeLocks: number }).wakeLocks)).toBeGreaterThan(0);
    await expect(page.getByText(SCREEN_MAY_SLEEP)).toHaveCount(0);

    // The game's storylines (each team's top 12 until the announcer chooses), each once, on its team's own board.
    const boards = page.getByRole("complementary", { name: /storylines$/ });
    await expect(boards).toHaveCount(2);
    expect(await boards.locator("[data-story]").count()).toBeGreaterThan(8);

    // A tap opens a tile; another of the same team replaces it; Esc closes the newest.
    await openTile(page, "Jaylen Pruitt");
    const pruitt = page.getByRole("article", { name: "Jaylen Pruitt, open" });
    await expect(pruitt).toBeVisible();
    await expect(page.locator("[data-tile][data-newest]").filter({ has: pruitt })).toHaveCount(1);
    const before = await page.getByRole("button", { name: "Open Obinna Nwachukwu" }).boundingBox();
    expect(before?.height ?? 0).toBeGreaterThan(0);
    await page.keyboard.press("Escape");
    await expect(pruitt).toBeHidden();
    await expect(page.getByRole("button", { name: "Open Jaylen Pruitt" })).toBeVisible();

    // Full screen comes and goes, and the board keeps working after.
    await page.getByRole("button", { name: "Full screen" }).click();
    await expect(page.getByRole("button", { name: "Exit full screen" })).toBeVisible();
    await page.evaluate(() => document.exitFullscreen());
    await expect(page.getByRole("button", { name: "Full screen" })).toBeVisible();
    await page.getByRole("button", { name: "Open Jaylen Pruitt" }).click();
    await expect(pruitt).toBeVisible();

    // Check a storyline off (Jed, Dec 8): it goes gray, a second click brings it back, and a reload keeps it.
    const story = page.locator("[data-story]").first();
    await story.click();
    await expect(story).toHaveAttribute("data-done", "");
    await expect(story).toHaveCSS("color", "rgb(125, 135, 151)");
    await story.click();
    await expect(story).not.toHaveAttribute("data-done", "");
    await story.click();
    await expect(story).toHaveAttribute("data-done", "");

    await page.reload();
    await expect(page.locator("[data-story]").first()).toHaveAttribute("data-done", "");
    await expect(page.getByRole("button", { name: "Open Jaylen Pruitt" })).toBeVisible();

    // Boxes | Rows flips the board where it stands, and a reload opens it in Rows.
    await page.getByRole("button", { name: "Rows", exact: true }).click();
    await expect(page.locator("[data-live-board] [data-view=rows]").first()).toBeVisible();
    await expect(page.locator("[data-story]").first()).toHaveAttribute("data-done", "");
    await expect(async () => {
      await page.reload();
      await expect(page.locator("[data-live-board] [data-view=rows]").first()).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: "Open Jaylen Pruitt" })).toBeVisible();
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);

    // Leaving the live screen loses nothing: Games has it under Live now, and Resume goes back (Jed, Dec 3).
    await page.goto("/games");
    const liveNow = page.getByRole("region", { name: "Live now" });
    await expect(liveNow).toContainText("Kettle Creek Comets at Ashford Glen Falcons");
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    expect(await smallText(page)).toEqual([]);
    await liveNow.getByRole("link", { name: "Resume Kettle Creek Comets at Ashford Glen Falcons" }).click();
    await expect(page).toHaveURL(liveUrl);
    await expect(page.getByRole("button", { name: "Open Jaylen Pruitt" })).toBeVisible();

    // End game asks once; Keep calling keeps the game.
    await page.getByRole("button", { name: "End game" }).click();
    const check = page.getByRole("dialog", { name: "End this game?" });
    await expect(check).toBeVisible();
    await check.getByRole("button", { name: "Keep calling" }).click();
    await expect(check).toBeHidden();
    await page.getByRole("button", { name: "End game" }).click();
    await check.getByRole("button", { name: "End game" }).click();
    await expect(page).toHaveURL(/\/games\/[0-9a-f-]+\/recap$/);
    const recapUrl = page.url();
    await expect(page.getByRole("heading", { level: 1, name: "Game over" })).toBeVisible();

    // The recap counted the game (Jed, Dec 5): Pruitt's tile was opened by hand twice, once before the reload,
    // and no name was ever heard, so he's the one missed name.
    await expect(page.getByText("2 tiles shown")).toBeVisible();
    await expect(page.getByRole("region", { name: "Names said most" })).toContainText("No names heard this game.");
    const missed = page.getByRole("region", { name: "Missed or unsure" });
    await expect(missed.getByRole("listitem")).toHaveCount(1);
    await expect(missed).toContainText("Jaylen Pruitt");
    await expect(missed).toContainText("Opened by hand twice");
    await expect(page.getByRole("link", { name: "Set up your next game" })).toHaveAttribute("href", "/games/new");

    // The game log (Jed, Dec 6: CSV): the players from the server, with the counts End game saved; the mic heard nothing here.
    const players = page.getByRole("link", { name: "Download players (spreadsheet)" });
    const csv = await (await page.request.get((await players.getAttribute("href")) ?? "")).text();
    expect(csv.split("\r\n")[0]).toBe("\uFEFFteam,number,first_name,last_name,times_said,opened_by_voice,opened_by_tap");
    expect(csv).toContain("\r\nFalcons,0,Jaylen,Pruitt,0,0,2\r\n");
    await expect(page.getByText("No record of what the mic heard is on this laptop. It's kept only on the laptop that called the game.")).toBeVisible();
    // The link saves the file itself (fetched first, so an error page is never saved).
    const [download] = await Promise.all([page.waitForEvent("download"), players.click()]);
    expect(download.suggestedFilename()).toMatch(/^statcast-\d{4}-\d{2}-\d{2}-players\.csv$/);
    await expect(page.getByRole("link", { name: "Print board" })).toHaveAttribute("href", /\/games\/[0-9a-f-]+\/print$/);
    await expect(page.getByRole("link", { name: "Invite a partner for next game" })).toHaveAttribute("href", /\/games\/[0-9a-f-]+\/invite$/);
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    expect(await smallText(page)).toEqual([]);

    // Fix pronunciation saves how the announcer says the name, on the player, for later games.
    await missed.getByRole("button", { name: "Fix pronunciation" }).click();
    await missed.getByLabel("How you say Pruitt").fill("PREW-it");
    await missed.getByRole("button", { name: "Save" }).click();
    await expect(missed.getByText("Saved for future games")).toBeVisible();
    expect(await pronunciationOf(teams.falcons, "Pruitt")).toEqual(["PREW-it"]);

    // The final score, typed under each team in the order they're named, saves itself.
    const score = page.getByRole("region", { name: "Final score" });
    await score.getByLabel("Kettle Creek Comets").fill("51");
    await score.getByLabel("Ashford Glen Falcons").fill("58");
    // Still in the last box, no Enter: a refresh or a closed tab would lose it otherwise.
    await expect(score.getByText("Saved.")).toBeVisible();

    // The live screen of an ended game shows its post-game page; Games lists it as completed, with the score, away first.
    await page.goto(liveUrl);
    await expect(page).toHaveURL(/\/recap$/);
    await page.goto("/games");
    await expect(page.getByRole("region", { name: "Live now" })).toHaveCount(0);
    const completed = page.getByRole("table", { name: /completed games/ });
    await expect(completed).toContainText("Kettle Creek Comets at Ashford Glen Falcons");
    await expect(completed).toContainText("51-58");

    // The completed row opens the recap again, as it was left.
    await completed.getByRole("link", { name: "Kettle Creek Comets at Ashford Glen Falcons" }).click();
    await expect(page).toHaveURL(recapUrl);
    await expect(page.getByRole("region", { name: "Final score" }).getByLabel("Kettle Creek Comets")).toHaveValue("51");
    await expect(page.getByRole("region", { name: "Final score" }).getByLabel("Ashford Glen Falcons")).toHaveValue("58");
    // A score that's already there isn't asked for again.
    await expect(page.getByRole("region", { name: "Final score" }).getByRole("status")).toHaveText("Saved.");
    await expect(page.getByText("2 tiles shown")).toBeVisible();

    // Print board opens the game's print page, in Rows as left above, one page a team (Jed, Dec 22).
    await page.getByRole("link", { name: "Print board" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Print" })).toBeVisible();
    await expect(page.getByRole("button", { name: "My board (Rows)" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-print-pages] [data-sheet]")).toHaveCount(2);
  });

  test("the test board: the real board, nothing counted, Done testing; Start game only on the game's day (Jed, Dec 6)", async ({ page }) => {
    test.setTimeout(120_000);
    await stubWakeLock(page);
    const email = await signIn(page, testEmail("test-board"));
    const { gameId } = await seed(email);
    await page.goto(`/games/${gameId}/test-board`);
    await expect(page).toHaveURL(new RegExp(`/games/${gameId}/test-board$`));
    await expect(page.getByText("Test board: nothing is counted")).toBeVisible();
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    // Before its day: no Start game.
    await expect(page.getByRole("button", { name: "Start game" })).toHaveCount(0);

    // A tap opens a tile, as on the live board, and nothing is kept for a recap.
    await openTile(page, "Jaylen Pruitt");
    await page.waitForTimeout(2500);
    expect(
      await page.evaluate(() => Object.keys(localStorage).filter((k) => /checkpoint|recap/i.test(k) && (localStorage.getItem(k) ?? "").includes("Pruitt"))),
    ).toEqual([]);

    // Done testing goes back to Games, and the game is still scheduled.
    await page.getByRole("button", { name: "Done testing" }).click();
    await expect(page).toHaveURL(/\/games$/);
    await expect(page.getByRole("table", { name: /scheduled games/ })).toContainText("Kettle Creek Comets at Ashford Glen Falcons");

    // On the game's own day, Start game takes it live.
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    try {
      await db.query("update called_games set game_date = (now() at time zone $2)::date, starts_at = now() + interval '10 minutes' where id = $1", [
        gameId,
        ZONE,
      ]);
    } finally {
      await db.end();
    }
    await page.goto(`/games/${gameId}/test-board`);
    await page.getByRole("button", { name: "Start game" }).click();
    await expect(page).toHaveURL(new RegExp(`/games/${gameId}/live$`), { timeout: 30_000 });
    await expect(page.getByRole("button", { name: "End game" })).toBeVisible();
  });

  test("Find a player opens anyone by number or name with the mic off, a lineman who isn't on the board too", async ({ page }) => {
    const email = await signIn(page, testEmail("live-find"));
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    const [home, away] = await (async () => {
      const ids: string[] = [];
      for (const school of ["Pinecrest", "Fernhill"]) {
        const { rows } = await db.query(
          "insert into rosters (owner_id, school, mascot, sport, season, roster_key) select id, $2, 'Owls', 'football', '2026-27', $2 || '|football' from users where email = $1 returning id, owner_id",
          [email, school],
        );
        for (const [i, [jersey, last, position]] of [
          ["12", "Bell", "QB"],
          ["64", `${school}man`, "OL"],
          ["6", "Reyes", "WR"],
        ].entries())
          await db.query(
            "insert into roster_players (roster_id, owner_id, sort_order, jersey, first_name, last_name, position) values ($1, $2, $3, $4, 'Ann', $5, $6)",
            [rows[0].id, rows[0].owner_id, i, jersey, last, position],
          );
        ids.push(rows[0].id);
      }
      return ids;
    })().finally(() => db.end());
    await page.goto(`/games/start?home=${home}&away=${away}`);
    const lineman = page.locator("[data-tile]", { hasText: "Fernhillman" }).first();
    await expect(page.getByRole("button", { name: "Turn on mic" })).toBeVisible();
    await expect(lineman).toBeHidden();

    await page.getByRole("button", { name: /^More:/ }).click();
    const find = page.getByRole("searchbox", { name: "Find a player" });
    await expect(find).toBeFocused();
    await page.keyboard.type("6");
    // The number itself first, then the ones that start with it.
    await expect(page.getByRole("list", { name: "Players found" }).getByRole("button")).toHaveText([/^6Ann Reyes/, /^6Ann Reyes/, /^64/, /^64/]);
    await find.fill("fernhillm");
    await page.keyboard.press("Enter");
    await expect(find).toHaveCount(0);
    await expect(lineman).toBeVisible();
    await expect(lineman).toHaveAttribute("data-open", "");
    await page.keyboard.press("Escape");
    await expect(lineman).toBeHidden();

    await page.getByRole("button", { name: /^More:/ }).click();
    await find.fill("zzz");
    await expect(page.getByText("Nobody on either team has that name or number.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(find).toHaveCount(0);
  });

  test("shows our own mic screen first, and picture help when the browser blocks the mic", async ({ page }) => {
    test.setTimeout(90_000);
    // The browser says the mic is blocked for this site (Playwright's own allows it).
    await page.addInitScript(() => {
      const denied = Object.assign(new EventTarget(), { state: "denied", name: "microphone", onchange: null });
      Object.defineProperty(navigator, "permissions", { configurable: true, value: { query: async () => denied } });
      navigator.mediaDevices.getUserMedia = async () => Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
    });
    const email = await signIn(page, testEmail("live-blocked"));
    const { teams } = await seed(email);
    await page.goto(`/games/start?home=${teams.falcons}&away=${teams.comets}`);
    const help = page.getByRole("dialog", { name: "Your browser is blocking the mic" });
    await expect(help).toBeVisible();
    // Chrome's steps first (this is Chrome), with Edge and Safari a tab away.
    const browsers = help.getByRole("group", { name: "Your browser" });
    await expect(browsers.getByRole("button", { name: "Chrome" })).toHaveAttribute("aria-pressed", "true");
    await browsers.getByRole("button", { name: "Safari" }).click();
    await expect(browsers.getByRole("button", { name: "Safari" })).toHaveAttribute("aria-pressed", "true");
    await help.getByRole("button", { name: "Close" }).click();
    await expect(help).toBeHidden();
    // Turn on mic while blocked opens the help again.
    await page.getByRole("button", { name: "Turn on mic" }).click();
    await expect(help).toBeVisible();
  });

  test("when listening stops, the bottom bar says why, that players still open by hand, and when it's back", async ({ page }) => {
    test.setTimeout(90_000);
    const deepgram = await fakeDeepgram(page);
    const email = await signIn(page, testEmail("live-dropped"));
    const { teams } = await seed(email);
    await page.goto(`/games/start?home=${teams.falcons}&away=${teams.comets}`);
    const bar = page.getByRole("contentinfo", { name: "What the mic hears" });
    const light = page.locator("[data-listening]");
    await page
      .getByRole("button", { name: /Turn on (my )?mic/ })
      .first()
      .click();
    await expect(light).toBeVisible();
    deepgram.say("Pruitt brings it up");
    await expect(bar).toContainText("Pruitt brings it up");

    // The connection goes: no old words left up as if they were new, and what to do meanwhile.
    deepgram.refuse({ status: 502, json: { code: "unavailable", error: "Deepgram token request failed (HTTP 500)." } });
    await deepgram.drop();
    await expect(bar).toContainText("The connection dropped. Trying again on its own. You can still open players by clicking them.");
    await expect(bar).not.toContainText("Pruitt brings it up");
    expect(await smallText(page)).toEqual([]);

    // Signed out in another tab.
    deepgram.refuse({
      status: 401,
      json: { code: "signed_out", error: "You've been signed out. Sign in again in a new tab, then come back here and try again." },
    });
    await expect(bar).toContainText("You've been signed out, so the mic isn't listening. Sign in again in a new tab and it picks up on its own.", {
      timeout: 15_000,
    });

    // Back, by itself.
    deepgram.refuse(null);
    await expect(light).toBeVisible({ timeout: 15_000 });
    await expect(bar).not.toContainText("signed out");
    deepgram.say("Pruitt again");
    await expect(bar).toContainText("Pruitt again");

    // Something only we can fix: never our own setup notes.
    deepgram.refuse({
      status: 401,
      json: { code: "invalid_key", error: "Deepgram rejected the API key (401). Check DEEPGRAM_API_KEY in .env.local and restart." },
    });
    await deepgram.drop();
    await expect(bar.getByRole("alert")).toContainText(
      "The mic can't listen right now. It's a problem on our side: turn the mic off and on to try again. You can still open players by clicking them.",
    );
    await expect(bar).not.toContainText("API");
  });

  test("yesterday's headset isn't here today: another mic comes on, and the bar says which", async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript(() => localStorage.setItem("spotter.inputDeviceId", "a-headset-left-at-home"));
    const deepgram = await fakeDeepgram(page);
    const email = await signIn(page, testEmail("live-headset"));
    const { teams } = await seed(email);
    await page.goto(`/games/start?home=${teams.falcons}&away=${teams.comets}`);
    await page.getByRole("button", { name: "Turn on mic" }).click();
    await expect(page.locator("[data-listening]")).toBeVisible();
    const bar = page.getByRole("contentinfo", { name: "What the mic hears" });
    await expect(bar).toContainText(/The mic you picked isn't plugged in\. Using .+\./);
    deepgram.say("Pruitt brings it up");
    await expect(page.getByRole("article", { name: "Jaylen Pruitt, open" })).toBeVisible();
    // Said twice, Esc still closes him on the first press; and he's back when said again.
    deepgram.say("Pruitt for three");
    await expect(bar).toContainText("Pruitt for three");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Open Jaylen Pruitt" })).toBeVisible();
    await expect(page.getByRole("article", { name: "Jaylen Pruitt, open" })).toHaveCount(0);
    deepgram.say("Pruitt again");
    await expect(page.getByRole("article", { name: "Jaylen Pruitt, open" })).toBeVisible();
    // Picking one ends it, and it's the one next time.
    await page.getByRole("button", { name: /^More/ }).click();
    await page.getByRole("menuitemradio").first().click();
    await expect(bar).not.toContainText("isn't plugged in");
  });

  test("says so when the browser won't keep the screen awake", async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "wakeLock", {
        configurable: true,
        value: { request: async () => Promise.reject(new DOMException("Not allowed", "NotAllowedError")) },
      });
    });
    const email = await signIn(page, testEmail("live-sleep"));
    const { teams } = await seed(email);
    await page.goto(`/games/start?home=${teams.falcons}&away=${teams.comets}`);
    await expect(page.getByText(SCREEN_MAY_SLEEP)).toBeVisible();
    expect(await smallText(page)).toEqual([]);
  });

  test("another account's game is not found", async ({ page, browser }) => {
    const owner = await signIn(page, testEmail("live-owner"));
    const { teams } = await seed(owner);
    await page.goto(`/games/start?home=${teams.falcons}&away=${teams.comets}`);
    await expect(page).toHaveURL(/\/live$/);
    const liveUrl = new URL(page.url()).pathname;

    const other = await browser.newPage();
    await signIn(other, testEmail("live-other"));
    // The page streams, so the status stays 200; what shows is the not-found page, and none of the game.
    await other.goto(liveUrl);
    await expect(other.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(other.locator("[data-live-board]")).toHaveCount(0);
    await expect(other.getByText("Pruitt")).toHaveCount(0);
    await other.close();
  });
});
