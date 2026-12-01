import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { missingForPracticeCall } from "../playwright.config";
import { makeAccount, type TestAccount } from "./session";

// =============================================================================
// Screenshots for a pull request (docs/BUILD_PROGRESS.md: every changed screen
// at 1440 x 900, website pages also at 390 wide). Not part of a normal test
// run, because it writes files into docs/screens. To take them:
//
//   SCREENSHOTS=phase-1 npm run test:e2e -- screenshots
//
// Add each phase's pages to SHOTS as the phase is built.
// =============================================================================

interface Shot {
  /** The file name, without ".png". */
  name: string;
  path: string;
  /** A website page is also taken at phone width. */
  phone?: boolean;
  /** Something to do before the picture, such as opening a modal. */
  before?: (page: import("@playwright/test").Page) => Promise<void>;
}

const SHOTS: Record<string, Shot[]> = {
  "phase-1": [
    { name: "components", path: "/dev/components", phone: true },
    {
      name: "components-modal",
      path: "/dev/components",
      before: async (page) => {
        await page.locator("#modal").getByRole("button", { name: "Delete team" }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
      },
    },
    {
      name: "components-toast",
      path: "/dev/components",
      before: async (page) => {
        await page.locator("#toasts").getByRole("button", { name: "Error" }).click();
        await expect(page.getByText("Couldn't save your changes.")).toBeVisible();
        await page.locator("#toasts").scrollIntoViewIfNeeded();
      },
    },
  ],
};

const phase = process.env.SCREENSHOTS ?? "";
const missing = missingForPracticeCall();
test.skip(!SHOTS[phase], "Skipped: set SCREENSHOTS to a phase (see the top of this file) to take screenshots.");
test.skip(missing.length > 0, `Skipped: the dev server only starts with ${missing.join(", ")}.`);

let admin: TestAccount;

test.beforeAll(async () => {
  admin = await makeAccount({ admin: true, name: "Jed Sandler" });
});

test.afterAll(async () => {
  await admin?.remove();
});

for (const shot of SHOTS[phase] ?? []) {
  test(`screenshot: ${shot.name}`, async ({ page, context, baseURL }) => {
    const folder = `docs/screens/${phase}`;
    mkdirSync(folder, { recursive: true });
    await admin.signIn(context, baseURL!);

    const sizes = [{ width: 1440, height: 900, suffix: "1440" }, ...(shot.phone ? [{ width: 390, height: 844, suffix: "390" }] : [])];
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto(shot.path);
      // A dev server that has just started may reload the page once while it compiles. Wait for it to settle.
      await page.waitForLoadState("networkidle");
      await expect(page.locator(".sb").first()).toBeVisible();
      // The fonts are part of the look, so wait for them.
      await page.evaluate(() => document.fonts.ready);
      await shot.before?.(page);
      // Let a toast finish fading in and a delayed skeleton appear, so the picture is of the settled page.
      await page.waitForTimeout(500);
      // A page with something opened over it is taken as the window shows it; the rest in full.
      await page.screenshot({ path: `${folder}/${shot.name}-${size.suffix}.png`, fullPage: !shot.before });
    }
  });
}
