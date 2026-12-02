import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { NO_DATABASE, hasDatabase, passWelcome, requestLink, sideScroll, signIn, smallText, testEmail } from "./helpers";

// Onboarding screen 1 (SPEC, User Onboarding; Jed, Dec 2): a new account's
// first signed-in page on a laptop is Welcome: name, sports, kind of
// announcing, Continue or Not now, then the page they asked for.

async function account(email: string) {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const { rows } = await db.query("select name, sports, other_sports, announcer_roles, onboarded_at from users where email = $1", [email]);
    return rows[0] as { name: string; sports: string[]; other_sports: string[]; announcer_roles: string[]; onboarded_at: Date | null };
  } finally {
    await db.end();
  }
}

const pill = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test.describe("a new account", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("meets Welcome first, saves everything with Continue, then goes on to the page it asked for", async ({ page }) => {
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

    await passWelcome(page, "Continue");
    await expect(page).toHaveURL(/\/teams$/);
    await expect(page.getByRole("banner").getByRole("button", { name: "Your account" })).toHaveText("DR");

    const saved = await account(email);
    expect(saved).toMatchObject({
      name: "Dana Ruiz",
      sports: ["ice_hockey", "soccer", "other"],
      other_sports: ["Rugby", "wrestling"],
      announcer_roles: ["public_address", "color"],
    });
    expect(saved.onboarded_at).not.toBeNull();

    // Done for good: no Welcome again, and its address sends them on.
    await page.goto("/games");
    await expect(page).toHaveURL(/\/games$/);
    await page.goto("/welcome?next=%2Fteams");
    await expect(page).toHaveURL(/\/teams$/);
  });

  test("Not now skips it for good and keeps what was picked", async ({ page }) => {
    const email = await signIn(page, testEmail("notnow"), { stayOnWelcome: true });
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(pill(page, "Football")).toBeEnabled();
    await pill(page, "Volleyball").click();
    await passWelcome(page, "Not now");
    await expect(page).toHaveURL(/\/home$/);

    const saved = await account(email);
    expect(saved).toMatchObject({ sports: ["volleyball"], announcer_roles: [] });
    expect(saved.onboarded_at).not.toBeNull();
    await page.goto("/teams");
    await expect(page).toHaveURL(/\/teams$/);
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
      await expect(page.getByRole("button", { name: "Not now" })).toBeInViewport();
    });
  }

  test("picking a pill never changes its size or moves the others", async ({ page }) => {
    await page.goto("/dev/styleguide/welcome");
    await expect(pill(page, "Football")).toBeEnabled();
    const boxes = () => Promise.all(["Football", "Baseball", "Soccer", "Other", "Color"].map((n) => pill(page, n).boundingBox()));
    const before = await boxes();
    for (const n of ["Football", "Soccer", "Color"]) await pill(page, n).click();
    expect(await boxes()).toEqual(before);
  });
});
