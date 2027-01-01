import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import {
  NO_DATABASE,
  fakeDeepgram,
  hasDatabase,
  passPractice,
  passRoster,
  passWelcome,
  requestLink,
  sideScroll,
  signIn,
  smallText,
  testEmail,
} from "./helpers";

// Onboarding screens 1 and 2 (SPEC, User Onboarding; Jed, Dec 2): a new
// account's first signed-in page on a laptop is Welcome (name, sports, kind of
// announcing). Continue goes on to how they heard about us; Not now skips
// both. Then the page they asked for.

async function account(email: string) {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query(
      "select id, name, sports, other_sports, announcer_roles, onboarded_at, how_heard, how_heard_which, how_heard_at, first_roster_at from users where email = $1",
      [email],
    );
    return rows[0] as {
      id: string;
      first_roster_at: Date | null;
      name: string;
      sports: string[];
      other_sports: string[];
      announcer_roles: string[];
      onboarded_at: Date | null;
      how_heard: string | null;
      how_heard_which: string | null;
      how_heard_at: Date | null;
    };
  } finally {
    await db.end();
  }
}

const pill = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test.describe("a new account", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("meets Welcome first, saves everything with Continue, answers screen 2, then goes on to the page it asked for", async ({ page }) => {
    const email = testEmail("welcome");
    await page.goto("/teams");
    await page.goto(await requestLink(page, email));
    await expect(page).toHaveURL(/\/welcome\?next=%2Fteams$/);
    await expect(page.getByRole("heading", { level: 1, name: "Welcome to StatCast" })).toBeVisible();
    // No header here (Jed, Dec 2); the bottom bar stays.
    await expect(page.getByRole("banner")).toHaveCount(0);
    await expect(page.getByRole("contentinfo")).toBeVisible();

    // An email-link account has no name yet, so Continue waits for one.
    const name = page.getByLabel("Your name", { exact: true });
    await expect(name).toHaveValue("");
    await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
    await name.fill("Dana Ruiz");

    // Several sports, a coming-soon one included; Other opens a line.
    await expect(page.getByRole("textbox", { name: "Which other sports?" })).toHaveCount(0);
    for (const sport of ["Ice hockey", "Basketball", "Soccer", "Other"]) await pill(page, sport).click();
    await expect(pill(page, "Soccer")).toHaveAttribute("aria-pressed", "true");
    await expect(pill(page, "Soccer")).toHaveAttribute("data-soon", "true");
    await page.getByRole("textbox", { name: "Which other sports?" }).fill("Rugby, wrestling");
    // Tapping again unpicks.
    await pill(page, "Basketball").click();
    await expect(pill(page, "Basketball")).toHaveAttribute("aria-pressed", "false");
    for (const role of ["PA", "Color"]) await pill(page, role).click();

    await passWelcome(page, "Continue", { stayOnHowHeard: true });

    // Screen 2, on the way to the same page. Screen 1 can't be opened again.
    await expect(page).toHaveURL(/\/welcome\/how-heard\?next=%2Fteams$/);
    await expect(page.getByRole("heading", { level: 1, name: "How did you hear about StatCast?" })).toBeVisible();
    await expect(page.getByRole("banner")).toHaveCount(0);
    expect((await account(email)).how_heard_at).toBeNull();
    await page.goto("/welcome?next=%2Fteams");
    await expect(page).toHaveURL(/\/welcome\/how-heard\?next=%2Fteams$/);
    // Search engine opens its line; AI swaps it.
    await expect(pill(page, "Search engine")).toBeEnabled();
    await pill(page, "Search engine").click();
    await expect(page.getByRole("textbox", { name: "Which search engine?" })).toBeFocused();
    await pill(page, "AI").click();
    await expect(page.getByRole("textbox", { name: "Which search engine?" })).toHaveCount(0);
    await page.getByRole("textbox", { name: "Which AI?" }).fill("ChatGPT");
    await page.getByRole("textbox", { name: "Which AI?" }).press("Enter");
    // The practice step, then screen 3, still on the way to the page asked for.
    await expect(page).toHaveURL(/\/welcome\/practice\?next=%2Fteams$/);
    await passPractice(page);
    await expect(page).toHaveURL(/\/welcome\/roster\?next=%2Fteams$/);
    await expect(page.getByRole("heading", { level: 1, name: "Upload Your First Roster to Get Started" })).toBeVisible();
    await passRoster(page);
    await expect(page).toHaveURL(/\/teams$/);
    await expect(page.getByRole("banner").getByRole("button", { name: "Your account" })).toHaveText("DR");

    const saved = await account(email);
    expect(saved).toMatchObject({
      name: "Dana Ruiz",
      sports: ["ice_hockey", "soccer", "other"],
      other_sports: ["Rugby", "wrestling"],
      announcer_roles: ["public_address", "color"],
    });
    expect(saved).toMatchObject({ how_heard: "ai", how_heard_which: "ChatGPT" });
    expect(saved.onboarded_at).not.toBeNull();
    expect(saved.how_heard_at).not.toBeNull();

    // Done for good: no onboarding again, and its addresses send them on.
    await page.goto("/games");
    await expect(page).toHaveURL(/\/games$/);
    await page.goto("/welcome?next=%2Fteams");
    await expect(page).toHaveURL(/\/teams$/);
    await page.goto("/welcome/how-heard");
    await expect(page).toHaveURL(/\/home$/);
    await page.goto("/welcome/roster");
    await expect(page).toHaveURL(/\/home$/);
  });

  test("screen 2: Another announcer moves on in one tap", async ({ page }) => {
    const email = await signIn(page, testEmail("heard-tap"), { stayOnWelcome: true });
    await page.getByLabel("Your name", { exact: true }).fill("Pat Lee");
    await passWelcome(page, "Continue", { stayOnHowHeard: true });
    await expect(pill(page, "Another announcer")).toBeEnabled();
    await pill(page, "Another announcer").click();
    await expect(page).toHaveURL(/\/welcome\/practice$/);
    expect(await account(email)).toMatchObject({ how_heard: "announcer", how_heard_which: null, first_roster_at: null });
  });

  test("only the end of onboarding leaves with a short slide left and fade (Jed, Dec 1)", async ({ page }) => {
    await signIn(page, testEmail("leave"), { stayOnWelcome: true });
    await page.getByLabel("Your name", { exact: true }).fill("Ari Cole");
    // Every frame, the lowest opacity and the furthest left the screen (main's first child) got. Client-side moves keep this running.
    const watch = () =>
      page.evaluate(() => {
        // Kept past the last step, which loads Home as a new page.
        const leave = { opacity: 1, x: 0 };
        const keep = () => sessionStorage.setItem("e2e-leave", JSON.stringify(leave));
        (window as unknown as { samePage: boolean }).samePage = true;
        keep();
        const frame = () => {
          const screen = document.querySelector("main > div");
          if (screen) {
            const style = getComputedStyle(screen);
            leave.opacity = Math.min(leave.opacity, Number(style.opacity));
            leave.x = Math.min(leave.x, new DOMMatrix(style.transform === "none" ? undefined : style.transform).m41);
            keep();
          }
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      });
    const seen = () => page.evaluate(() => JSON.parse(sessionStorage.getItem("e2e-leave") ?? "null") as { opacity: number; x: number });

    // Screen 1 to screen 2, and screen 2 to screen 3, swap without it.
    await watch();
    await passWelcome(page, "Continue", { stayOnHowHeard: true });
    await expect(page.getByRole("heading", { level: 1, name: "How did you hear about StatCast?" })).toBeVisible();
    expect(await seen()).toEqual({ opacity: 1, x: 0 });
    await watch();
    await expect(pill(page, "Another announcer")).toBeEnabled();
    await pill(page, "Another announcer").click();
    // The practice step (Jed, Dec 6) has no screen to watch: it's the board.
    await passPractice(page);
    await watch();
    await expect(page.getByRole("heading", { level: 1, name: "Upload Your First Roster to Get Started" })).toBeVisible();
    expect(await seen()).toEqual({ opacity: 1, x: 0 });

    // Screen 3's Not now, the last screen, slides it up to 16px left as it fades, then Home.
    await watch();
    const notNow = page.getByRole("button", { name: "Not now", exact: true });
    await expect(notNow).toBeEnabled();
    await notNow.click();
    await expect(page).toHaveURL(/\/home$/);
    // Home is loaded fresh: what the browser prefetched during onboarding sends /home back here (Jed, Dec 7: "Nothing happens after I press yes").
    expect(await page.evaluate(() => "samePage" in window)).toBe(false);
    const left = await seen();
    expect(left.opacity).toBeLessThan(0.5);
    expect(left.x).toBeLessThan(-4);
    expect(left.x).toBeGreaterThanOrEqual(-16);
  });

  test("screen 2: Not now keeps the first tap, and it isn't asked again", async ({ page }) => {
    const email = await signIn(page, testEmail("heard-half"), { stayOnWelcome: true });
    await page.getByLabel("Your name", { exact: true }).fill("Lee Park");
    await passWelcome(page, "Continue", { stayOnHowHeard: true });
    await expect(pill(page, "Social media")).toBeEnabled();
    await pill(page, "Social media").click();
    // What was typed isn't kept: Not now leaves "which" blank (Jed, Dec 2).
    await page.getByRole("textbox", { name: "Which social media?" }).fill("Instagram");
    await page.getByRole("button", { name: "Not now", exact: true }).click();
    await expect(page).toHaveURL(/\/welcome\/practice$/);
    const saved = await account(email);
    expect(saved).toMatchObject({ how_heard: "social", how_heard_which: null });
    expect(saved.how_heard_at).not.toBeNull();
    // The practice step comes back until it's done.
    await page.goto("/teams");
    await expect(page).toHaveURL(/\/welcome\/practice\?next=%2Fteams$/);
  });

  test("screen 2 comes back on the next visit until it's answered or skipped", async ({ page }) => {
    await signIn(page, testEmail("heard-later"), { stayOnWelcome: true });
    await page.getByLabel("Your name", { exact: true }).fill("Kim Ono");
    await passWelcome(page, "Continue", { stayOnHowHeard: true });
    await page.goto("/games");
    await expect(page).toHaveURL(/\/welcome\/how-heard\?next=%2Fgames$/);
  });

  test("Not now skips it and screen 2 for good, keeps what was picked, and still shows screen 3 (Jed, Dec 1)", async ({ page }) => {
    const email = await signIn(page, testEmail("notnow"), { stayOnWelcome: true });
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(pill(page, "Football")).toBeEnabled();
    await pill(page, "Volleyball").click();
    await passWelcome(page, "Not now", { stayOnRoster: true });
    await expect(page).toHaveURL(/\/welcome\/roster$/);
    await passRoster(page);
    await expect(page).toHaveURL(/\/home$/);

    const saved = await account(email);
    expect(saved).toMatchObject({ sports: ["volleyball"], announcer_roles: [], how_heard: null });
    expect(saved.onboarded_at).not.toBeNull();
    expect(saved.how_heard_at).not.toBeNull();
    await page.goto("/teams");
    await expect(page).toHaveURL(/\/teams$/);
  });

  test("the practice step: our mic screen, three names on the made-up board, then the roster (Jed, Dec 6)", async ({ page }) => {
    test.setTimeout(90_000);
    // Playwright's browser has the mic allowed: say it hasn't been asked, so our screen shows first.
    await page.addInitScript(() => {
      const prompt = Object.assign(new EventTarget(), { state: "prompt", name: "microphone", onchange: null });
      Object.defineProperty(navigator, "permissions", { configurable: true, value: { query: async () => prompt } });
    });
    const deepgram = await fakeDeepgram(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    const email = await signIn(page, testEmail("practice-step"), { stayOnWelcome: true });
    await passWelcome(page, "Not now", { stayOnPractice: true });
    await expect(page).toHaveURL(/\/welcome\/practice$/);
    await expect(page.getByRole("heading", { level: 1, name: "Say three names" })).toBeVisible();
    const gate = page.getByRole("dialog", { name: "Turn on your mic" });
    await expect(gate).toBeVisible();
    await expect(gate).toContainText("Audio is processed live and never stored.");
    // Skip stays above our screen.
    await expect(page.getByRole("button", { name: "Skip", exact: true })).toBeVisible();
    await gate.getByRole("button", { name: "Turn on my mic" }).click();
    await expect(gate).toBeHidden();
    expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    expect(await smallText(page)).toEqual([]);

    const status = page.getByRole("status", { name: /of 3 names/ });
    await expect(status).toHaveAccessibleName("0 of 3 names");
    await expect.poll(() => deepgram.open()).toBe(true);
    // A tap opens a tile and counts for nothing (Jed, Dec 7: "Voice only").
    await page.getByRole("button", { name: "Open Jaylen Pruitt" }).click();
    await page.getByRole("button", { name: "Open Obinna Nwachukwu" }).click();
    await expect(page.getByRole("button", { name: "Close Obinna Nwachukwu" })).toBeVisible();
    await expect(status).toHaveAccessibleName("0 of 3 names");
    // Said out loud it counts, even with its tile already open; said again, still once.
    deepgram.say("pruitt brings it up");
    await expect(status).toHaveAccessibleName("1 of 3 names");
    deepgram.say("back to pruitt");
    // Listening stops: the bar says so, and that Skip is there. Then it's back by itself.
    const bar = page.getByRole("contentinfo", { name: "What the mic hears" });
    deepgram.refuse({ status: 502, json: { code: "unavailable", error: "HTTP 500" } });
    await deepgram.drop();
    await expect(bar).toContainText("The connection dropped. Trying again on its own. Skip goes on without it.");
    deepgram.refuse(null);
    await expect(bar).not.toContainText("The connection dropped", { timeout: 15_000 });
    // Two Carters open together: one name said.
    deepgram.say("carter with the rebound");
    await expect(page.getByRole("button", { name: "Close Isaiah Carter" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Close Darius Carter" })).toBeVisible();
    await expect(status).toHaveAccessibleName("2 of 3 names");
    deepgram.say("hargrove for three");
    await expect(status).toHaveAccessibleName("3 of 3 names");
    // Esc closes the newest tile, as the tile says and as on the live board.
    await expect(page.getByRole("button", { name: "Close Tyson Hargrove" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("button", { name: "Close Tyson Hargrove" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Close Isaiah Carter" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "That's how it works" })).toBeVisible();
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/welcome\/roster$/, { timeout: 30_000 });
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    try {
      expect((await db.query("select practice_at is not null as done from users where email = $1", [email])).rows[0].done).toBe(true);
    } finally {
      await db.end();
    }
    // Done for good.
    await page.goto("/welcome/practice");
    await expect(page).toHaveURL(/\/welcome\/roster$/);
  });

  test("on the way to a booth-partner invite, only the name is asked, and the rest is skipped", async ({ page }) => {
    const email = await signIn(page, testEmail("partner"), { stayOnWelcome: true });
    await page.goto("/welcome?next=%2Fjoin%2FABC234");
    await expect(page.getByLabel("Your name", { exact: true })).toBeVisible();
    await expect(page.getByText("Sports you call")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Not now" })).toHaveCount(0);
    await page.getByLabel("Your name", { exact: true }).fill("Sam Ortiz");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/join\/ABC234$/);

    const saved = await account(email);
    expect(saved).toMatchObject({ name: "Sam Ortiz", sports: [] });
    expect(saved.onboarded_at).not.toBeNull();
    expect(saved.how_heard_at).not.toBeNull();
    expect(saved.first_roster_at).not.toBeNull();
  });
});

test.describe("Welcome's layout (fake data)", () => {
  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
  ] as const) {
    test(`no text under 18px, no side scroll, and both buttons on screen at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/dev/styleguide/welcome");
      await expect(pill(page, "Football")).toBeEnabled();
      for (const sport of ["Basketball", "Soccer", "Other"]) await pill(page, sport).click();
      await expect(page.getByRole("textbox", { name: "Which other sports?" })).toBeVisible();
      expect(await smallText(page)).toEqual([]);
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
      await expect(page.getByRole("button", { name: "Not now" })).toBeInViewport({ ratio: 1 });
    });
  }

  test("picking a pill never changes its size or moves the others", async ({ page }) => {
    await page.goto("/dev/styleguide/welcome");
    await expect(pill(page, "Football")).toBeEnabled();
    const boxes = () => Promise.all(["Football", "Baseball", "Soccer", "Other", "Color"].map((n) => pill(page, n).boundingBox()));
    // Measured once the pills are drawn and still: on CI's first, cold page load they can be missing for a moment (Dec 2 flake).
    let before: Awaited<ReturnType<typeof boxes>> = [];
    await expect(async () => {
      before = await boxes();
      expect(before.every((box) => box !== null)).toBe(true);
      expect(await boxes()).toEqual(before);
    }).toPass();
    for (const n of ["Football", "Soccer", "Color"]) await pill(page, n).click();
    expect(await boxes()).toEqual(before);
  });
});

test.describe("screen 2's layout (fake data)", () => {
  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
  ] as const) {
    test(`five choices on one row, no text under 18px, no side scroll at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/dev/styleguide/how-heard");
      await expect(pill(page, "AI")).toBeEnabled();
      const tops = await Promise.all(
        ["Another announcer", "Search engine", "AI", "Social media", "Other"].map(async (n) => (await pill(page, n).boundingBox())?.y),
      );
      expect(new Set(tops).size).toBe(1);
      await pill(page, "Other").click();
      await expect(page.getByRole("textbox", { name: "What was it?" })).toBeVisible();
      expect(await smallText(page)).toEqual([]);
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
      await expect(page.getByRole("button", { name: "Continue" })).toBeInViewport();
      await expect(page.getByRole("button", { name: "Not now" })).toBeInViewport();
    });
  }
});
