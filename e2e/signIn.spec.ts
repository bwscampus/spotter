import { expect, test } from "@playwright/test";
import { NO_DATABASE, hasDatabase, linkFor, passWelcome, requestLink, sideScroll, smallText, testEmail } from "./helpers";

// Sign-in (SPEC, Sign-In Screen; Jed, Dec 1): Google or an emailed link, the
// gate on signed-in pages, and back to where you were. Links come from the test
// server's outbox (no email is sent). Google's own consent screen can't be
// driven here.

test.describe("signed out", () => {
  test("a signed-in page sends you to sign-in, remembering where you were", async ({ page }) => {
    test.skip(!hasDatabase(), NO_DATABASE);
    await page.goto("/teams");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fteams$/);
    await expect(page.getByRole("heading", { level: 1, name: "Welcome to StatCast" })).toBeVisible();
    await expect(page.getByRole("banner")).toHaveCount(0);
    await expect(page.getByRole("contentinfo")).toBeVisible();
  });

  test("the Sign-In screen has Google first, then the email line", async ({ page }) => {
    await page.goto("/sign-in");
    const google = page.getByRole("button", { name: "Continue with Google" });
    await expect(google).toHaveClass(/bg-azure/);
    await expect(page.getByRole("button", { name: "Send me a sign-in link" })).not.toHaveClass(/bg-azure/);
    await page.getByRole("button", { name: "Send me a sign-in link" }).click();
    await expect(page.getByText("Enter an email address, like name@example.com.")).toBeVisible();
    // A slip only the server used to catch, as "The link didn't send. Try again in a moment.", which never helped.
    await page.getByLabel("Your email", { exact: true }).fill("dana@gmail.c");
    await page.getByRole("button", { name: "Send me a sign-in link" }).click();
    await expect(page.getByText("Enter an email address, like name@example.com.")).toBeVisible();
    await expect(page.getByText("The link didn't send")).toHaveCount(0);
  });

  test("before the page is ready, the form can't send, and never puts the email in the address", async ({ browser }) => {
    // JavaScript off: the page as it is before React runs.
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/sign-in");
    await expect(page.getByRole("button", { name: "Send me a sign-in link" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeDisabled();
    // Without JavaScript the streamed copy stays in the page beside the first one: check every form.
    const methods = await page.locator("form").evaluateAll((forms) => forms.map((f) => f.getAttribute("method")));
    expect(methods.length).toBeGreaterThan(0);
    for (const method of methods) expect(method).toBe("post");
    await context.close();
  });

  test("Privacy has no header when you're signed out", async ({ page }) => {
    test.skip(!hasDatabase(), NO_DATABASE);
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { level: 1, name: "Privacy" })).toBeVisible();
    await expect(page.getByRole("banner")).toHaveCount(0);
  });

  test("the old emailed-link addresses still answer, and point to sign-in", async ({ page }) => {
    for (const path of ["/auth/verify?token=old", "/reset-password?token=old"]) {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole("heading", { name: "Passwords are gone" })).toBeVisible();
      await page.getByRole("link", { name: "Sign in" }).click();
      await expect(page).toHaveURL(/\/sign-in$/);
    }
  });

  test("an address someone would guess for signing in goes to sign-in", async ({ page }) => {
    for (const path of ["/login", "/log-in", "/signin", "/signup", "/sign-up", "/register"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/sign-in$/);
      await expect(page.getByRole("heading", { name: "Welcome to StatCast" })).toBeVisible();
    }
  });

  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
  ] as const) {
    test(`no text under 18px and no side scroll on sign-in at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/sign-in");
      expect(await smallText(page)).toEqual([]);
      expect(await sideScroll(page)).toBeLessThanOrEqual(0);
    });
  }
});

test("an emailed link signs you in, back on the page you asked for, and Sign out signs you out", async ({ page }) => {
  test.skip(!hasDatabase(), NO_DATABASE);
  const email = testEmail("flow");
  await page.goto("/teams");
  const link = await requestLink(page, email);
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  await expect(page.getByText("It works for 15 minutes.")).toBeVisible();
  expect(link).not.toContain(email);

  await page.goto(link);
  // A new account meets onboarding screen 1 first, then goes on to the page.
  await expect(page).toHaveURL(/\/welcome\?next=%2Fteams$/);
  await passWelcome(page);
  await expect(page).toHaveURL(/\/teams$/);
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Teams", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(header.getByRole("button", { name: "Your account" })).toHaveText("E");

  // Signed in, Privacy has the header with no tab underlined (Jed, Dec 1).
  await page.goto("/privacy");
  await expect(page.getByRole("banner")).toBeVisible();
  await expect(page.getByRole("banner").locator('[aria-current="page"]')).toHaveCount(0);

  // The Sign-In screen sends a signed-in visitor on.
  await page.goto("/sign-in?next=%2Fgames");
  await expect(page).toHaveURL(/\/games$/);

  // The profile window: the email, and Sign out.
  await page.getByRole("button", { name: "Your account" }).click();
  const dialog = page.getByRole("dialog", { name: "Your profile" });
  await expect(dialog.getByText(email, { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto("/home");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("a link works once: opening it again says so", async ({ page }) => {
  test.skip(!hasDatabase(), NO_DATABASE);
  const email = testEmail("once");
  await page.goto("/sign-in?next=%2Fgames");
  const link = await requestLink(page, email);
  await page.goto(link);
  await expect(page).toHaveURL(/\/welcome\?next=%2Fgames$/);
  await page.context().clearCookies();
  await page.goto(link);
  await expect(page).toHaveURL(/\/sign-in\?/);
  await expect(page.getByText("That link has expired or was already used. Send a new one.")).toBeVisible();
});

test("Send it again sends a second link, and Use a different email goes back", async ({ page }) => {
  test.skip(!hasDatabase(), NO_DATABASE);
  const email = testEmail("again");
  await page.goto("/sign-in");
  const first = await requestLink(page, email);
  await page.getByRole("button", { name: "Send it again" }).click();
  await expect(page.getByText("Sent again.")).toBeVisible();
  expect(await linkFor(email)).not.toBe(first);
  await page.getByRole("button", { name: "Use a different email" }).click();
  await expect(page.getByLabel("Your email", { exact: true })).toBeVisible();
});

test("a link can't send you off the site", async ({ page }) => {
  test.skip(!hasDatabase(), NO_DATABASE);
  const email = testEmail("offsite");
  await page.goto("/sign-in?next=%2F%2Fevil.example");
  await page.goto(await requestLink(page, email));
  await expect(page).toHaveURL(/localhost:\d+\/welcome$/);
  await passWelcome(page);
  await expect(page).toHaveURL(/localhost:\d+\/home$/);
});
