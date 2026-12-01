import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

// Screenshots for a pull request, only when asked:
//   SCREENSHOTS=design-system npm run test:e2e -- screenshots
// writes docs/screens/design-system/*.png at 1280x800 and 1440x900 (the routine's sizes),
// plus a full-page shot of each. Fake data only.

const name = process.env.SCREENSHOTS;
type Shot = { file: string; path: string; night?: boolean; signedIn?: boolean; sent?: boolean; account?: boolean };
const SHOTS: Shot[] = [
  { file: "styleguide", path: "/dev/styleguide" },
  { file: "styleguide-night", path: "/dev/styleguide", night: true },
  { file: "home-sample", path: "/dev/styleguide/home" },
  { file: "home-sample-night", path: "/dev/styleguide/home", night: true },
  { file: "home", path: "/home", signedIn: true },
  { file: "teams", path: "/teams", signedIn: true },
  { file: "games", path: "/games", signedIn: true },
  { file: "privacy", path: "/privacy", signedIn: true },
  { file: "landing", path: "/" },
  { file: "sign-in", path: "/sign-in" },
  { file: "sign-in-sample-sent", path: "/dev/styleguide/sign-in", sent: true },
  { file: "sign-in-expired", path: "/sign-in?failed=link" },
  { file: "sign-in-email", path: "/dev/styleguide/sign-in/email" },
  { file: "account-window", path: "/home", signedIn: true, account: true },
];

test.skip(!name, "Set SCREENSHOTS=<folder name> to take screenshots.");

for (const shot of SHOTS) {
  test(`screenshot ${shot.file}`, async ({ page }) => {
    const dir = `docs/screens/${name}`;
    mkdirSync(dir, { recursive: true });
    // A made-up address. Signing in again with it is fine: the account already exists.
    if (shot.signedIn) await signIn(page, "dana.reyes@example.com");
    for (const [width, height] of [
      [1280, 800],
      [1440, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto(shot.path);
      if (shot.night) {
        // The styleguide has its own mode switch, which would reset a mode set from outside; use it.
        const toggle = page.getByRole("button", { name: "Night booth" });
        if (await toggle.count()) await toggle.click();
        else await page.evaluate(() => (document.documentElement.dataset.mode = "night"));
        await page.waitForFunction(() => document.documentElement.dataset.mode === "night");
      }
      if (shot.sent) {
        await expect(page.getByRole("button", { name: "Send me a sign-in link" })).toBeEnabled();
        await page.getByLabel("Your email", { exact: true }).fill("dana.reyes@example.com");
        await page.getByRole("button", { name: "Send me a sign-in link" }).click();
        await page.getByRole("heading", { name: "Check your email" }).waitFor();
      }
      if (shot.account) await page.getByRole("button", { name: "Your account" }).click();
      await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${dir}/${shot.file}-${width}.png` });
      if (width === 1440) await page.screenshot({ path: `${dir}/${shot.file}-full.png`, fullPage: true });
    }
  });
}
