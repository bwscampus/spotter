import { expect, test, type Page } from "@playwright/test";
import { hashPassword } from "@/lib/server/password";
import { missingForPracticeCall } from "../playwright.config";
import { clearLockout, makePasswordAccount, removeAccountByEmail, type PasswordAccount } from "./session";

// =============================================================================
// The sign-in screens (build phase 4), in a real browser, one test per state
// in the designs: sign in, wrong password, paused, create account, forgot
// password, check your email, new password, an expired link, confirming an
// address, and the old /login addresses.
//
// No email is ever sent: the server runs with no email provider
// (playwright.config.ts), and a test that needs an emailed link makes its
// token straight in the database. Every address here is made up.
// =============================================================================

const missing = missingForPracticeCall();
test.skip(missing.length > 0, `Skipped: the dev server only starts with ${missing.join(", ")}.`);

const PASSWORD = "Friday Night Lights 22";
let account: PasswordAccount;

test.beforeAll(async () => {
  account = await makePasswordAccount(await hashPassword(PASSWORD));
});
test.afterAll(async () => {
  await account?.remove();
});

const email = (page: Page) => page.getByLabel("Email", { exact: true });
const password = (page: Page) => page.getByLabel("Password", { exact: true });
const alertBox = (page: Page, head: string) => page.getByRole("alert").filter({ hasText: head });

async function signIn(page: Page, address: string, secret: string) {
  await email(page).fill(address);
  await password(page).fill(secret);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("sign in: the right password goes to your Home", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome back.");
  await expect(page.getByText("WHAT WE KEEP, AND WHAT WE DON’T")).toBeVisible();
  await signIn(page, account.email, PASSWORD);
  await expect(page).toHaveURL(/\/home$/);

  // Signed in, the sign-in page has nothing to offer: it goes straight on.
  await page.goto("/sign-in");
  await expect(page).toHaveURL(/\/home$/);
});

test("sign in: an email that can't be right is caught before anything is sent", async ({ page }) => {
  await page.goto("/sign-in");
  await signIn(page, "coach.jed@example", "whatever");
  await expect(page.getByText("That email is missing something. Check the part after the @.")).toBeVisible();
  await expect(email(page)).toHaveAttribute("aria-invalid", "true");
});

test("sign in: a wrong password says how many tries are left, and so does an address with no account", async ({ page }) => {
  await clearLockout(account.email);
  await page.goto("/sign-in");
  await signIn(page, account.email, "not the password");
  const wrong = alertBox(page, "That password doesn't match.");
  await expect(wrong).toContainText("Try again, or reset it. 4 tries left before a short lockout.");
  await expect(wrong.getByRole("link", { name: "Reset password" })).toHaveAttribute("href", "/forgot-password");
  await expect(password(page)).toHaveAttribute("aria-invalid", "true");

  // Nobody's address gets exactly the same words: the screen never says who has an account.
  const nobody = `nobody-${Date.now()}@example.test`;
  await signIn(page, nobody, "not the password");
  await expect(wrong).toContainText("4 tries left before a short lockout.");
  await clearLockout(nobody);
  await clearLockout(account.email);
});

test("sign in: five wrong tries pause it for 15 minutes, the button counts down, and a reset still works", async ({ page }) => {
  await clearLockout(account.email);
  await page.goto("/sign-in");
  for (const left of [4, 3, 2]) {
    await signIn(page, account.email, "not the password");
    await expect(alertBox(page, "That password doesn't match.")).toContainText(`${left} tries left`);
  }
  await signIn(page, account.email, "not the password");
  await expect(alertBox(page, "That password doesn't match.")).toContainText("1 try left before a short lockout.");
  await signIn(page, account.email, "not the password");

  const paused = alertBox(page, "Too many tries.");
  await expect(paused).toContainText("For your security, sign-in is paused for 15 minutes. You can still reset your password now.");
  await expect(page.getByText(/Try again in 1[45]:\d\d/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toHaveCount(0);

  // Reloading doesn't get round it, and the right password is not even tried.
  await page.reload();
  await signIn(page, account.email, PASSWORD);
  await expect(alertBox(page, "Too many tries.")).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in$/);

  // The way out the alert offers: set a new password from an emailed link.
  await paused.getByRole("link", { name: "Reset password" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  const token = await account.issueLink("reset");
  await page.goto(`/reset-password?token=${token}`);
  await page.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Type it again", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test("the password field can be shown and hidden", async ({ page }) => {
  await page.goto("/sign-in");
  await password(page).fill("a secret");
  await expect(password(page)).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show the password" }).click();
  await expect(password(page)).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide the password" }).click();
  await expect(password(page)).toHaveAttribute("type", "password");
});

test("create account: a short password and a bad email are caught, with what to do", async ({ page }) => {
  await page.goto("/sign-up");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Set up your first game.");
  await expect(page.getByText("WHAT YOU GET")).toBeVisible();
  await expect(page.getByText("At least 10 characters. A short sentence works.")).toBeVisible();
  await expect(page.getByText(/about 15 minutes/i)).toHaveCount(0);

  await email(page).fill("coach.jed@example");
  await password(page).fill("hunter22");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("That email is missing something. Check the part after the @.")).toBeVisible();
  await expect(page.getByText("Too short. Use at least 10 characters.")).toBeVisible();
  await expect(password(page)).toHaveAttribute("aria-invalid", "true");
  await expect(page).toHaveURL(/\/sign-up$/);
});

test("create account: it goes to Check your email, saves where it came from, and can resend once a minute", async ({ page }) => {
  const address = `e2e-new-${Date.now()}@example.test`;
  try {
    await page.goto("/sign-up?from=demo&utm_source=Newsletter_1");
    await email(page).fill(address);
    await password(page).fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page).toHaveURL(/\/check-email$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Check your email.");
    await expect(page.getByText(`We sent a link to ${address}. It works for 24 hours.`)).toBeVisible();
    // The address is never put in the address bar.
    expect(page.url()).not.toContain("example.test");

    await page.getByRole("button", { name: "Resend the link" }).click();
    // With no email provider in a test the resend is refused, and the page says so plainly.
    await expect(page.getByRole("alert").filter({ hasText: "That didn't send." })).toBeVisible();

    // The account works before the address is confirmed: "Continue for now" goes in.
    await page.getByRole("link", { name: "Continue for now" }).click();
    await expect(page).not.toHaveURL(/\/check-email/);
    await expect(page).not.toHaveURL(/\/sign-in/);
  } finally {
    const made = await removeAccountByEmail(address);
    expect(made).toEqual({ existed: true, source: "demo", verified: false });
  }
});

test("create account: an address that already has an account gets the same screen, so nobody can ask who has one", async ({ page }) => {
  await page.goto("/sign-up");
  await email(page).fill(account.email);
  await password(page).fill("Some Other Password 9");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/check-email$/);
  await expect(page.getByText("If that address already has an account, the email says so instead, and you can sign in.")).toBeVisible();
  await expect(page.getByText(/already have an account\./i)).toHaveCount(0);
});

test("forgot password: it goes to Check your email, which says 30 minutes and waits a minute between sends", async ({ page }) => {
  await page.goto("/forgot-password");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Reset your password.");
  await email(page).fill("coach.jed@example");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("That email is missing something. Check the part after the @.")).toBeVisible();

  await email(page).fill(account.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page).toHaveURL(/\/check-email$/);
  await expect(page.getByText(`We sent a link to ${account.email}. It works for 30 minutes. Open it on this device.`)).toBeVisible();

  await page.getByRole("button", { name: "Resend the link" }).click();
  await expect(page.getByText(/Sent\. You can resend in 0:5\d/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Resend the link" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Go back and fix it" })).toHaveAttribute("href", "/forgot-password");
});

test("new password: the two must match and be long enough, then it saves and signs in", async ({ page }) => {
  await clearLockout(account.email);
  const token = await account.issueLink("reset");
  await page.goto(`/reset-password?token=${token}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pick a new password.");
  await expect(page.getByText("This signs you out everywhere else.")).toBeVisible();
  // The token is taken out of the address bar at once.
  await expect(page).toHaveURL(/\/reset-password$/);

  const first = page.getByLabel("New password", { exact: true });
  const again = page.getByLabel("Type it again", { exact: true });
  await first.fill("short");
  await again.fill("short");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page.getByText("Too short. Use at least 10 characters.")).toBeVisible();

  await first.fill(PASSWORD);
  await again.fill("Something Else 123");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page.getByText("Those two don't match. Type it again.")).toBeVisible();

  await again.fill(PASSWORD);
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page).toHaveURL(/\/home$/);
});

test("an expired or used reset link goes to Forgot password, which says so", async ({ page }) => {
  const token = await account.issueLink("reset", { expired: true });
  await page.goto(`/reset-password?token=${token}`);
  await page.getByLabel("New password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Type it again", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page).toHaveURL(/\/forgot-password\?expired=1$/);
  await expect(alertBox(page, "That link expired.")).toContainText("Reset links work for 30 minutes. Send a new one below.");

  // The page with no link at all says what it needs.
  await page.goto("/reset-password");
  await expect(alertBox(page, "This page needs a reset link.")).toBeVisible();
});

test("a confirmation link confirms the address once, and a second click says it didn't work", async ({ page }) => {
  const fresh = await makePasswordAccount(await hashPassword(PASSWORD), { unconfirmed: true });
  try {
    const token = await fresh.issueLink("verify");
    await page.goto(`/auth/verify?token=${token}`);
    await expect(page.getByText("Email confirmed.")).toBeVisible();
    await expect(page).toHaveURL(/\/auth\/verify$/);
    expect(await fresh.confirmed()).toBe(true);

    await page.goto(`/auth/verify?token=${token}`);
    await expect(alertBox(page, "That link didn't work.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Send a new link" })).toBeVisible();
  } finally {
    await fresh.remove();
  }
});

test("the old /login addresses still work", async ({ page }) => {
  await page.goto("/login");
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.goto("/login?mode=signup&from=demo");
  await expect(page).toHaveURL(/\/sign-up\?/);
  expect(new URL(page.url()).searchParams.get("from")).toBe("demo");
  await page.goto("/login?error=recovery");
  await expect(page).toHaveURL(/\/forgot-password\?/);
  expect(new URL(page.url()).searchParams.get("expired")).toBe("1");
  await expect(page.getByRole("alert").filter({ hasText: "That link expired." })).toBeVisible();
  // A page that needs an account sends a visitor to the new sign-in page.
  await page.goto("/teams");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("the sign-in screens have one header, 44px controls, and work at phone width", async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ["/sign-in", "/sign-up", "/forgot-password", "/check-email", "/reset-password", "/auth/verify"]) {
      await page.goto(path);
      await expect(page.locator(".sb").first()).toBeVisible();
      await expect(page.locator("header")).toHaveCount(1);
      await expect(page.locator("[data-old-chrome]")).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${path} at ${width}`).toBeLessThanOrEqual(0);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("main button, main input, main form a, header a, footer a")]
          .filter((element) => element.offsetParent !== null && element.getBoundingClientRect().height < 43.5)
          .map((element) => `${element.tagName} "${(element.textContent || element.getAttribute("aria-label") || "").trim().slice(0, 30)}" ${Math.round(element.getBoundingClientRect().height)}px`),
      );
      expect(small, `${path} at ${width}`).toEqual([]);
    }
  }
});
