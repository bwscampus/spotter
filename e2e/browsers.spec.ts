import { expect, test, type Browser, type BrowserContextOptions } from "@playwright/test";
import { readFileSync } from "node:fs";
import pg from "pg";
import { NO_DATABASE, hasDatabase, linkFor, passWelcome, requestLink, sideScroll, smallText, testEmail } from "./helpers";

// The browser check and phones (SPEC, Sign-In Screen; Jed, Dec 2), with
// Chromium dressed up as each browser: its User-Agent, and for phones and
// tablets a phone's screen and touch. Chrome, Edge and Safari get in (Jed, Dec
// 6: Safari as it is); Firefox and anything else see "Use Chrome or Edge";
// phones and tablets are never blocked and are sent on to the laptop.

const UA = {
  chrome: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36",
  edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0",
  opera: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 OPR/125.0.0.0",
  safari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15",
  firefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:145.0) Gecko/20100101 Firefox/145.0",
  unknown: "SomeBrowser/1.0 (X11; Linux x86_64)",
  iPhone: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1",
  androidFirefox: "Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0",
};
const PHONE: BrowserContextOptions = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const laptop = (userAgent: string): BrowserContextOptions => ({ userAgent, viewport: { width: 1280, height: 800 } });

async function open(browser: Browser, options: BrowserContextOptions, path: string) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  await page.goto(path);
  return { context, page };
}

test.describe("laptops that get in", () => {
  for (const [name, ua] of [
    ["Chrome", UA.chrome],
    ["Edge", UA.edge],
    ["Opera (Chrome's engine)", UA.opera],
  ] as const) {
    test(`${name} sees the usual Sign-In screen, with no Safari line`, async ({ browser }) => {
      const { context, page } = await open(browser, laptop(ua), "/sign-in");
      await expect(page.getByRole("heading", { level: 1, name: "Welcome to StatCast" })).toBeVisible();
      await expect(page.getByText(/Safari works with one extra step/)).toHaveCount(0);
      await context.close();
    });
  }

  test("Safari signs up with no extra line and no extra step (Jed, Dec 6)", async ({ browser }) => {
    test.skip(!hasDatabase(), NO_DATABASE);
    const { context, page } = await open(browser, laptop(UA.safari), "/sign-in");
    await expect(page.getByRole("heading", { level: 1, name: "Welcome to StatCast" })).toBeVisible();
    await expect(page.getByText(/mic check/i)).toHaveCount(0);
    const email = testEmail("safari");
    await page.goto(await requestLink(page, email));
    await expect(page).toHaveURL(/\/welcome$/);
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    const { rows } = await db.query("select mic_check_required from users where email = $1", [email]);
    await db.end();
    expect(rows[0].mic_check_required).toBe(false);
    await context.close();
  });
});

test.describe("laptops that see Use Chrome or Edge", () => {
  for (const [name, ua] of [
    ["Firefox", UA.firefox],
    ["an unknown browser", UA.unknown],
  ] as const) {
    test(`${name}: Sign-In and app pages, at their own address; public pages stay readable`, async ({ browser }) => {
      const { context, page } = await open(browser, laptop(ua), "/sign-in");
      await expect(page).toHaveURL(/\/sign-in$/);
      await expect(page.getByRole("heading", { level: 1, name: "Use Chrome or Edge" })).toBeVisible();
      await expect(page.getByText("StatCast’s live board listens through your microphone, and Chrome and Edge handle that best.")).toBeVisible();
      await expect(page.getByRole("link", { name: "Download Chrome" })).toHaveAttribute("href", "https://www.google.com/chrome/");
      await expect(page.getByRole("link", { name: "Download Edge" })).toHaveAttribute("href", "https://www.microsoft.com/edge/download");
      await expect(page.getByRole("button", { name: "Copy this page's link" })).toBeVisible();
      await expect(page.getByRole("contentinfo")).toBeVisible();

      // Not sent to sign-in first: the same screen, at the page's own address.
      await page.goto("/teams");
      await expect(page).toHaveURL(/\/teams$/);
      await expect(page.getByRole("heading", { level: 1, name: "Use Chrome or Edge" })).toBeVisible();

      for (const [path, title] of [
        ["/privacy", "Privacy"],
        ["/", "Say the name. See the stats."],
      ]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      }
      expect(await smallText(page)).toEqual([]);
      await context.close();
    });
  }

  test("an account made in Chrome, opened in Firefox, sees Use Chrome or Edge too", async ({ browser }) => {
    test.skip(!hasDatabase(), NO_DATABASE);
    const chrome = await open(browser, laptop(UA.chrome), "/sign-in");
    await chrome.page.goto(await requestLink(chrome.page, testEmail("switch")));
    await passWelcome(chrome.page);
    await expect(chrome.page).toHaveURL(/\/home$/);
    const signedIn = await chrome.context.storageState();
    await chrome.context.close();

    const firefox = await open(browser, { ...laptop(UA.firefox), storageState: signedIn }, "/home");
    await expect(firefox.page).toHaveURL(/\/home$/);
    await expect(firefox.page.getByRole("heading", { level: 1, name: "Use Chrome or Edge" })).toBeVisible();
    await firefox.context.close();
  });
});

test.describe("phones and tablets are never blocked", () => {
  for (const [name, ua] of [
    ["an iPhone", UA.iPhone],
    ["Firefox on Android", UA.androidFirefox],
  ] as const) {
    test(`${name} sees Send StatCast to your laptop`, async ({ browser }) => {
      const { context, page } = await open(browser, { ...PHONE, userAgent: ua }, "/sign-in");
      await expect(page.getByRole("heading", { level: 1, name: "Send StatCast to your laptop" })).toBeVisible();
      await expect(page.getByText("Sign up here and we’ll email you a link that opens on your laptop.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
      await context.close();
    });
  }

  for (const [name, ua] of [
    ["in Safari", UA.safari],
    ["in Firefox", UA.firefox],
  ] as const) {
    test(`an iPad asking for the desktop site ${name} (a Mac with a touch screen) is a tablet`, async ({ browser }) => {
      const { context, page } = await open(browser, { userAgent: ua, viewport: { width: 1024, height: 1366 }, hasTouch: true }, "/sign-in");
      await expect(page.getByRole("heading", { level: 1, name: "Send StatCast to your laptop" })).toBeVisible();
      await context.close();
    });
  }
});

test("a phone signs up, gets the laptop email, Copy link and a reminder; the laptop link signs the laptop in, once", async ({ browser, baseURL }) => {
  test.skip(!hasDatabase(), NO_DATABASE);
  const email = testEmail("phone");
  const phone = await open(browser, { ...PHONE, userAgent: UA.iPhone, permissions: ["clipboard-read", "clipboard-write"] }, "/sign-in");
  const { page } = phone;
  await page.goto(await requestLink(page, email));

  // The continue page, and the one email it asks for.
  await expect(page).toHaveURL(/\/continue-on-laptop\?next=%2Fhome$/);
  await expect(page.getByRole("heading", { level: 1, name: "Continue on your laptop" })).toBeVisible();
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  const laptopLink = await linkFor(email, "continue");
  expect(laptopLink).toContain("/api/auth/laptop-handoff/verify?token=");
  expect(laptopLink).not.toContain(email);

  // Copy link holds the plain address, never a sign-in link.
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("button", { name: "Link copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}/home`);

  // The reminder: a calendar file at 7 pm with the same plain address.
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /^Remind me (tonight|tomorrow) at 7$/ }).click()]);
  expect(download.suggestedFilename()).toBe("statcast-reminder.ics");
  const ics = readFileSync((await download.path())!, "utf8");
  expect(ics).toContain(`URL:${baseURL}/home`);
  expect(ics).not.toContain("token");

  // Look around on this phone: the app, view only, with the two-row header and no Create game.
  await page.getByRole("link", { name: "Look around on this phone" }).click();
  await expect(page).toHaveURL(/\/home$/);
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Teams", exact: true })).toBeVisible();
  await expect(header.getByRole("link", { name: "Create game" })).toBeHidden();
  expect(await sideScroll(page)).toBeLessThanOrEqual(0);

  // Reloading the continue page sends no second email.
  await page.goto("/continue-on-laptop?next=%2Fhome");
  await expect(page.getByText("We emailed a link to")).toBeVisible();
  expect(await linkFor(email, "continue")).toBe(laptopLink);
  await phone.context.close();

  // The laptop: onboarding screen 1 first (Jed, Dec 2: on the laptop, not the phone), then where they left off.
  const laptopContext = await open(browser, laptop(UA.chrome), laptopLink);
  await passWelcome(laptopContext.page);
  await expect(laptopContext.page).toHaveURL(/\/home$/);
  await expect(laptopContext.page.getByRole("banner").getByRole("link", { name: "Create game" })).toBeVisible();
  await laptopContext.page.getByRole("button", { name: "Your account" }).click();
  await expect(laptopContext.page.getByRole("dialog").getByText(email, { exact: true })).toBeVisible();
  await laptopContext.context.close();

  // Once only.
  const again = await open(browser, laptop(UA.chrome), laptopLink);
  await expect(again.page).toHaveURL(/\/sign-in\?failed=handoff$/);
  await expect(again.page.getByText("That laptop link has expired or was already used. Sign in here instead.")).toBeVisible();
  await again.context.close();
});

test.describe("hover shows what the mouse is on (Jed, Dec 2)", () => {
  const background = (el: Element) => getComputedStyle(el).backgroundColor;

  test("frosted buttons and the profile button turn a darker gray; Sign out turns red", async ({ page }) => {
    await page.goto("/dev/styleguide/phone-home");
    const profile = page.getByRole("button", { name: "Your account" });
    const before = await profile.evaluate(background);
    await profile.hover();
    await expect.poll(() => profile.evaluate(background)).not.toBe(before);

    await profile.click();
    const signOut = page.getByRole("dialog").getByRole("button", { name: "Sign out" });
    await signOut.hover();
    await expect.poll(() => signOut.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(180, 35, 24)");

    await page.goto("/dev/styleguide/sign-in");
    const send = page.getByRole("button", { name: "Send me a sign-in link" });
    await expect(send).toBeEnabled();
    const idle = await send.evaluate(background);
    await send.hover();
    await expect.poll(() => send.evaluate(background)).not.toBe(idle);
  });
});

test("a link asked for on a phone but opened on the laptop goes straight to the page, with no laptop email", async ({ browser }) => {
  test.skip(!hasDatabase(), NO_DATABASE);
  const email = testEmail("phone-to-laptop-inbox");
  const phone = await open(browser, { ...PHONE, userAgent: UA.iPhone }, "/sign-in");
  const link = await requestLink(phone.page, email);
  await phone.context.close();

  const laptopContext = await open(browser, laptop(UA.chrome), link);
  await passWelcome(laptopContext.page);
  await expect(laptopContext.page).toHaveURL(/\/home$/);
  await expect(laptopContext.page.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
  await expect(linkFor(email, "continue")).rejects.toThrow();
  await laptopContext.context.close();
});

test("a browser that won't copy shows the link itself, on the phone's page and on Use Chrome or Edge", async ({ browser, baseURL }) => {
  test.skip(!hasDatabase(), NO_DATABASE);
  const noCopy = () => Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
  const phone = await open(browser, { ...PHONE, userAgent: UA.iPhone }, "/sign-in");
  await phone.context.addInitScript(noCopy);
  // The email fails too, so Copy link is all there is.
  await phone.page.route("**/laptop-handoff/send", (route) => route.fulfill({ status: 500, body: "{}" }));
  await phone.page.goto(await requestLink(phone.page, testEmail("nocopy")));
  await expect(phone.page.getByText(/didn.t send\. Copy the link instead/)).toBeVisible();
  await phone.page.getByRole("button", { name: "Copy link" }).click();
  await expect(phone.page.getByText(`${baseURL}/home`, { exact: true })).toBeVisible();
  await expect(phone.page.getByText(/link in the email/)).toHaveCount(0);
  await phone.context.close();

  const firefox = await open(browser, laptop(UA.firefox), "/sign-in");
  await firefox.page.evaluate(noCopy);
  await firefox.page.getByRole("button", { name: "Copy this page's link" }).click();
  await expect(firefox.page.getByText(`${baseURL}/sign-in`, { exact: true })).toBeVisible();
  await firefox.context.close();
});
