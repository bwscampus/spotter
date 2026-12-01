import { expect, test, type Page } from "@playwright/test";
import { missingForPracticeCall } from "../playwright.config";
import { makeAccount, type TestAccount } from "./session";

// =============================================================================
// The public website (build phase 3), in a real browser: the home page, How
// it works, the demo board, Contact, the legal pages and "page not found".
// Nobody is signed in unless a test says so. No test here sends a real email:
// playwright.config.ts starts the server with no email provider.
// =============================================================================

const missing = missingForPracticeCall();
test.skip(missing.length > 0, `Skipped: the dev server only starts with ${missing.join(", ")}.`);

const PAGES = ["/", "/how-it-works", "/demo", "/contact", "/privacy", "/terms"];

const board = (page: Page) => page.getByTestId("game-board");
const openBoxes = (page: Page) => board(page).locator("[data-overlay]:visible");

/**
 * A stand-in for the browser's speech recognition, so a test can "say" a
 * phrase. The real one needs a microphone and, in Chrome, Google's service.
 */
async function fakeSpeech(page: Page) {
  await page.addInitScript(() => {
    type Rec = { onresult?: (event: unknown) => void; onend?: () => void };
    const scope = window as unknown as Record<string, unknown>;
    class FakeRecognition {
      onresult?: (event: unknown) => void;
      onend?: () => void;
      start() {
        scope.__recognition = this;
      }
      stop() {
        this.onend?.();
      }
      abort() {}
    }
    scope.SpeechRecognition = FakeRecognition;
    scope.webkitSpeechRecognition = FakeRecognition;
    scope.__say = (phrase: string, index = 0) => {
      const result = Object.assign([{ transcript: phrase }], { isFinal: true });
      (scope.__recognition as Rec).onresult?.({ resultIndex: index, results: { length: index + 1, [index]: result } });
    };
  });
}
const say = (page: Page, phrase: string, index = 0) =>
  page.evaluate(([text, at]) => (window as unknown as { __say: (phrase: string, index: number) => void }).__say(text as string, at as number), [phrase, index]);

test("the home page says what it is, and its board opens a box on a tap", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Say the name. The stats are already up.");
  await expect(page.getByRole("link", { name: "Try it free" }).first()).toHaveAttribute("href", /^\/sign-up\?from=/);
  await expect(board(page)).toBeVisible();

  await page.locator("#demo").getByRole("button", { name: "Banks", exact: true }).click();
  await expect(openBoxes(page)).toHaveCount(1);
  await expect(openBoxes(page)).toContainText("BANKS");
});

test("the home page's board shows itself off until it is touched, then stops", async ({ page }) => {
  await page.goto("/");
  // The slideshow opens one more box every few seconds, three at most.
  await expect(openBoxes(page)).toHaveCount(3, { timeout: 15_000 });
  await page.locator("#demo").getByRole("button", { name: "Webb", exact: true }).click();
  await expect(openBoxes(page)).toHaveCount(1);
  await page.waitForTimeout(3500);
  await expect(openBoxes(page)).toHaveCount(1);
});

test("the home page's slideshow also stops for a keyboard", async ({ page }) => {
  await page.goto("/");
  await expect(openBoxes(page)).toHaveCount(2, { timeout: 15_000 });
  const banks = board(page).locator('[data-rest][aria-label="#5 Elijah Banks"]:visible').first();
  await banks.focus();
  await page.keyboard.press("Enter");
  await expect(openBoxes(page)).toHaveCount(1);
  await page.waitForTimeout(3500);
  await expect(openBoxes(page)).toHaveCount(1);
  await expect(openBoxes(page)).toContainText("BANKS");
});

test("the demo opens boxes by tap, three at most, and flips the ball", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByRole("status").filter({ hasText: "Mic off" })).toBeVisible();
  // With no box open, no storyline is lit, not even the one about the game itself.
  await expect(board(page).locator('[data-story][data-on="true"]')).toHaveCount(0);
  for (const name of ["Whitford", "Castellano", "Banks", "Reece"]) await page.getByRole("button", { name, exact: true }).click();
  await expect(openBoxes(page)).toHaveCount(3);
  await expect(openBoxes(page).filter({ hasText: "WHITFORD" })).toHaveCount(0);
  // Castellano is still open but no longer the newest, so his storyline is not the lit one.
  await page.getByRole("button", { name: "Castellano", exact: true }).click();
  await expect(board(page).locator('[data-story][data-on="true"]')).toHaveText(/Castellano 57 yards from 1,000/);

  await expect(board(page).getByText("VALLEY RIDGE · OFFENSE")).toBeVisible();
  await page.getByRole("button", { name: /Flip possession/ }).click();
  await expect(board(page).getByText("HARBOR PREP · OFFENSE")).toBeVisible();
});

test("the demo hears a name through the browser's speech recognition and the real matcher", async ({ page }) => {
  await fakeSpeech(page);
  await page.goto("/demo");
  await board(page).getByRole("button", { name: "Start listening" }).click();
  await expect(page.getByTestId("board-status")).toHaveText("Listening");

  await say(page, "Play action, Whitford");
  await expect(openBoxes(page)).toHaveCount(1);
  await expect(openBoxes(page)).toContainText("WHITFORD");
  await expect(page.getByText('Heard: "Play action, Whitford"')).toBeVisible();

  // A word that is nobody's name opens nothing.
  await say(page, "what a beautiful night for football", 1);
  await expect(openBoxes(page)).toHaveCount(1);

  await board(page).getByRole("button", { name: "Stop listening" }).click();
  await expect(page.getByTestId("board-status")).toHaveText("Not listening");

  // The mic turned on again: the browser counts its phrases from 0 again, and the same name must still open.
  await board(page).getByRole("button", { name: "Wrong player" }).click();
  await expect(openBoxes(page)).toHaveCount(0);
  await board(page).getByRole("button", { name: "Start listening" }).click();
  await say(page, "Whitford keeps it himself");
  await expect(openBoxes(page)).toHaveCount(1);
});

test("the demo says so when the browser can't listen, and tapping still works", async ({ page }) => {
  await page.addInitScript(() => {
    const scope = window as unknown as Record<string, unknown>;
    delete scope.SpeechRecognition;
    delete scope.webkitSpeechRecognition;
    Object.defineProperty(window, "SpeechRecognition", { value: undefined, configurable: true });
    Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined, configurable: true });
  });
  await page.goto("/demo");
  await board(page).getByRole("button", { name: "Start listening" }).click();
  await expect(page.getByText("This browser has no speech recognition. Tap a name.")).toBeVisible();
  await page.getByRole("button", { name: "Mensah", exact: true }).click();
  await expect(openBoxes(page)).toHaveCount(1);
});

test("the demo talks to nobody but this site: no Deepgram, no token, no analytics", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  await fakeSpeech(page);
  await page.goto("/demo");
  await board(page).getByRole("button", { name: "Start listening" }).click();
  await say(page, "Castellano up the middle");
  await expect(openBoxes(page)).toHaveCount(1);
  const origin = new URL(page.url()).origin;
  expect(asked.filter((url) => !url.startsWith(origin))).toEqual([]);
  expect(asked.filter((url) => /\/api\/(deepgram|events|game-logs|games)/.test(url))).toEqual([]);
});

test("nothing inside the website's boards animates", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "Okonkwo", exact: true }).click();
  const moving = await board(page).evaluate((root) =>
    [root, ...root.querySelectorAll("*")].filter((element) => {
      const style = getComputedStyle(element);
      return style.animationName !== "none" || style.transitionDuration.split(",").some((each) => parseFloat(each) > 0);
    }).length,
  );
  expect(moving).toBe(0);
});

test("no page is wider than a phone, and the board scrolls sideways inside its own box", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.locator(".sb").first()).toBeVisible();
    const wider = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(wider, path).toBeLessThanOrEqual(0);
  }
  await page.goto("/demo");
  const region = page.getByRole("region", { name: /The demo board/ });
  expect(await region.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
});

test("every button, field and menu link is at least 44px tall, on a laptop and on a phone", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator(".sb").first()).toBeVisible();
      const small = await page.evaluate(() => {
        // Links inside a sentence are as tall as the sentence; everything that stands alone must be easy to hit.
        const alone = [...document.querySelectorAll<HTMLElement>("button, select, textarea, input:not([type=radio]):not([type=hidden]), header a, footer a, nav a")];
        return alone
          .filter((element) => element.offsetParent !== null && element.getBoundingClientRect().height < 43.5)
          .map((element) => `${element.tagName} "${(element.textContent || element.getAttribute("aria-label") || "").trim().slice(0, 30)}" ${Math.round(element.getBoundingClientRect().height)}px`);
      });
      expect(small, `${path} at ${width}`).toEqual([]);
    }
  }
});

test("sections rise in as they are scrolled to, and are simply there with reduced motion", async ({ page }) => {
  await page.goto("/how-it-works");
  const last = page.locator("[data-rise]").last();
  await expect(last).toHaveCSS("opacity", "0");
  await last.scrollIntoViewIfNeeded();
  await expect(last).toHaveCSS("opacity", "1");
  expect(await last.evaluate((element) => getComputedStyle(element).transitionDuration)).toContain("0.22s");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/how-it-works");
  for (const section of await page.locator("[data-rise]").all()) await expect(section).toHaveCSS("opacity", "1");
});

test("contact: a missing email is listed at the top with the keyboard on it, then the message sends", async ({ page }) => {
  await page.goto("/contact");
  await page.getByLabel("Message", { exact: true }).fill("The Harbor Prep roster photo read 00 as 0.");
  await page.getByRole("button", { name: "Send message" }).click();

  const summary = page.getByText("Fix this to continue:").locator("..");
  await expect(summary).toBeFocused();
  await expect(page.getByLabel("Email", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await summary.getByRole("link", { name: "Add an email so I can write back." }).click();
  await expect(page.getByLabel("Email", { exact: true })).toBeFocused();

  await page.getByLabel("Email", { exact: true }).fill("coach@example.com");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByRole("heading", { name: "Got it. Thanks." })).toBeVisible();
  await expect(page.getByText("I'll reply to coach@example.com.")).toBeVisible();
  // No copy is promised to an address that may not be the visitor's own.
  await expect(page.getByText(/a copy went/i)).toHaveCount(0);

  await page.getByRole("button", { name: "Send another" }).click();
  await expect(page.getByRole("button", { name: "Send message" })).toBeVisible();
});

test("contact: when the send fails, the form says so and keeps what was typed", async ({ page }) => {
  await page.route("**/api/contact", (route) => route.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ code: "not_sent", error: "x" }) }));
  await page.goto("/contact");
  await page.getByLabel("Email", { exact: true }).fill("coach@example.com");
  await page.getByLabel("Message", { exact: true }).fill("Hello there");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText(/That didn't send\./)).toBeVisible();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("Hello there");
});

test("the legal pages list their sections, jump to them, and link to each other", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Privacy policy");
  await expect(page.getByText("THE SHORT VERSION")).toBeVisible();
  const contents = page.getByRole("navigation", { name: "On this page" });
  await contents.getByRole("link", { name: /Game logs \(opt-in\)/ }).click();
  await expect(page.getByRole("heading", { name: /Game logs \(opt-in\)/ })).toBeInViewport();
  await contents.getByRole("link", { name: /Terms of service/ }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Terms of service");
});

test("Try it free goes to Create account with where it was clicked, and Sign in to the sign-in page", async ({ page }) => {
  await page.goto("/how-it-works");
  await page.getByRole("link", { name: "Try it free" }).first().click();
  await expect(page).toHaveURL(/\/sign-up\?from=header$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Set up your first game.");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("the old header is gone from the website's pages", async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.locator("header")).toHaveCount(1);
    await expect(page.locator("[data-old-chrome]")).toHaveCount(0);
  }
});

test.describe("signed in", () => {
  let account: TestAccount;
  test.beforeAll(async () => {
    account = await makeAccount({ name: "Dana Ortiz" });
  });
  test.afterAll(async () => {
    await account?.remove();
  });

  test("the home page goes to your own Home, and a public page offers the way there", async ({ page, context, baseURL }) => {
    await account.signIn(context, baseURL!);
    await page.goto("/");
    await expect(page).toHaveURL(/\/home$/);
    await page.goto("/privacy");
    await expect(page.getByRole("link", { name: "Go to your home" })).toHaveAttribute("href", "/home");
    await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(0);
  });

  test("an address that doesn't exist shows the not-found page, with only its own header", async ({ page, context, baseURL }) => {
    await account.signIn(context, baseURL!);
    const response = await page.goto("/no-such-page");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Flag on the play. This page doesn't exist.");
    await expect(page.getByRole("link", { name: "Back to home" })).toHaveAttribute("href", "/home");
    // The old header is in the page for this address, and hidden by the new page's frame.
    await expect(page.locator("[data-old-chrome]")).toBeHidden();
  });
});
