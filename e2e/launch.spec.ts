import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import pg from "pg";
import { EMAIL_OUTBOX } from "../playwright.config";
import { NO_DATABASE, hasDatabase, sideScroll, signIn, testEmail } from "./helpers";

// Launch-ready (Dec 6, Claude's calls; Jed delegated): the four bottom-bar
// pages, Contact through to the inbox (the outbox, never sent), /admin as a 404
// for anyone but an admin, Delete my account through to the signed-out landing,
// and events read back from app_events (e2e records them: RECORD_EVENTS=1).
// Every name and address is made up.

// The app's own connection, or the database owner's (CI's MIGRATION_DATABASE_URL) for what only the owner may do.
async function withDb<T>(fn: (db: pg.Client) => Promise<T>, owner = false): Promise<T> {
  const connectionString = owner ? (process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL) : process.env.DATABASE_URL;
  const db = new pg.Client({ connectionString });
  await db.connect();
  try {
    return await fn(db);
  } finally {
    await db.end();
  }
}

test.describe("the bottom-bar pages", () => {
  for (const [path, heading] of [
    ["/privacy", "Privacy"],
    ["/terms", "Terms"],
    ["/about", "About StatCast"],
    ["/contact", "Contact"],
  ] as const) {
    test(`${path} says what it is, with no side scroll at 1280`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expect(page.getByText("Coming soon")).toHaveCount(0);
      expect(await sideScroll(page)).toBe(0);
    });
  }

  test("Privacy names every service that sees data, and the short version", async ({ page }) => {
    await page.goto("/privacy");
    const main = page.getByRole("main");
    await expect(main.getByText("The short version")).toBeVisible();
    for (const name of ["Deepgram", "OpenRouter", "Resend", "Railway", "Google"]) await expect(main.getByText(name).first()).toBeVisible();
    await expect(main.getByText("inbox@example.com").first()).toBeVisible();
  });
});

test.describe("Contact", () => {
  test("a message goes to the inbox, and an empty one is held back", async ({ page }) => {
    const from = testEmail("contact");
    await page.goto("/contact");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByRole("status")).toHaveCount(0);

    await page.getByLabel("Your email").fill(from);
    // Too long: said, and every word of it kept.
    const long = "The roster didn't read right. ".repeat(140);
    await page.getByLabel("Message").fill(long);
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText(/^That's \d+ characters too long to send here/)).toBeVisible();
    await expect(page.getByLabel("Message")).toHaveValue(long);

    await page.getByLabel("Message").fill("The roster for the Kettle Creek Comets read one number wrong.");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Sent. Thanks for writing.")).toBeVisible();
    await expect(page.getByText(`We'll reply to ${from}`)).toBeVisible();

    const sent = readFileSync(EMAIL_OUTBOX, "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { kind: string; to: string; subject?: string })
      .filter((each) => each.kind === "contact");
    expect(sent.at(-1)?.to).toBe("inbox@example.com");
  });
});

test.describe("accounts, events and /admin", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("/admin is a 404 for a normal account, and the board for an admin", async ({ page }) => {
    const email = await signIn(page, testEmail("admin"));
    // Streamed, as every signed-in page here: the not-found page, the same as for any other address.
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Admin" })).toHaveCount(0);

    // Only the database owner may set is_admin (0055), as Jed's own account is set on testrun2. Locally DATABASE_URL is the owner.
    await withDb((db) => db.query("update users set is_admin = true where email = $1", [email]), true);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1, name: "Admin" })).toBeVisible();
    await expect(page.getByText(email).first()).toBeVisible();
  });

  test("a visit records home_viewed with no account, and sign-up records signup_completed once", async ({ page }) => {
    // The batch leaves a few seconds after the first event; its visit id is the tab's own.
    const sent = page.waitForRequest((request) => request.url().endsWith("/api/events") && request.postData()?.includes("home_viewed") === true, {
      timeout: 20_000,
    });
    await page.goto("/");
    const visit = (JSON.parse((await sent).postData() ?? "{}") as { session_id?: string }).session_id;
    expect(visit).toMatch(/^[0-9a-f-]{36}$/);
    await expect
      .poll(() => withDb(async (db) => (await db.query("select owner_id, env from app_events where session_id = $1 and name = 'home_viewed'", [visit])).rows), {
        timeout: 15_000,
      })
      .toEqual([{ owner_id: null, env: "preview" }]);

    const email = await signIn(page, testEmail("events"));
    await expect
      .poll(() =>
        withDb(
          async (db) =>
            (
              await db.query(
                "select count(*)::int as n from app_events e join users u on u.id = e.owner_id where u.email = $1 and e.name = 'signup_completed'",
                [email],
              )
            ).rows[0].n,
        ),
      )
      .toBe(1);
  });

  test("Delete my account asks for DELETE, then deletes it and lands signed out", async ({ page }) => {
    const email = await signIn(page, testEmail("delete"));
    await page.goto("/home");
    await page.getByRole("banner").getByRole("button", { name: "Your account" }).click();
    const dialog = page.getByRole("dialog", { name: "Your profile" });
    await expect(dialog.getByRole("button", { name: "Profile" })).toHaveAttribute("aria-current", "page");
    await dialog.getByRole("button", { name: "Account", exact: true }).click();
    await expect(dialog.getByRole("button", { name: "Account", exact: true })).toHaveAttribute("aria-current", "page");
    // The window loads the account's data when it opens.
    await expect(dialog.getByText(email, { exact: true })).toBeVisible({ timeout: 15_000 });
    await dialog.getByRole("button", { name: "Delete my account" }).click();

    const confirm = dialog.getByRole("button", { name: "Delete my account" });
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel("Type DELETE to confirm").fill("delete");
    await expect(confirm).toBeDisabled();
    await expect(dialog.getByText("In capital letters: DELETE.")).toBeVisible();
    await dialog.getByLabel("Type DELETE to confirm").fill("DELETE");
    await confirm.click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("status").filter({ hasText: "Your account was deleted." })).toBeVisible();
    expect(await withDb(async (db) => (await db.query("select count(*)::int as n from users where email = $1", [email])).rows[0].n)).toBe(0);
    // Signed out: a signed-in page sends them to sign-in.
    await page.goto("/home");
    await expect(page).toHaveURL(/\/sign-in/);
  });
});
