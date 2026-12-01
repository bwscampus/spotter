import { mkdirSync } from "node:fs";
import { test } from "@playwright/test";

// Screenshots for a pull request, only when asked:
//   SCREENSHOTS=design-system npm run test:e2e -- screenshots
// writes docs/screens/design-system/*.png at 1280x800 and 1440x900 (the routine's sizes),
// plus a full-page shot of each. Fake data only.

const name = process.env.SCREENSHOTS;
const SHOTS = [
  { file: "styleguide", path: "/dev/styleguide" },
  { file: "styleguide-night", path: "/dev/styleguide", night: true },
  { file: "home-sample", path: "/dev/styleguide/home" },
  { file: "home-sample-night", path: "/dev/styleguide/home", night: true },
  { file: "home", path: "/home" },
  { file: "teams", path: "/teams" },
  { file: "games", path: "/games" },
  { file: "privacy", path: "/privacy" },
  { file: "landing", path: "/" },
];

test.skip(!name, "Set SCREENSHOTS=<folder name> to take screenshots.");

for (const shot of SHOTS) {
  test(`screenshot ${shot.file}`, async ({ page }) => {
    const dir = `docs/screens/${name}`;
    mkdirSync(dir, { recursive: true });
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
      await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${dir}/${shot.file}-${width}.png` });
      if (width === 1440) await page.screenshot({ path: `${dir}/${shot.file}-full.png`, fullPage: true });
    }
  });
}
