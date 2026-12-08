import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { signIn, testEmail } from "./helpers";

// Screenshots for a pull request, only when asked:
//   SCREENSHOTS=design-system npm run test:e2e -- screenshots
// writes docs/screens/design-system/*.png at 1280x800 and 1440x900 (the routine's sizes),
// plus a full-page shot of each. Fake data only.

const name = process.env.SCREENSHOTS;
type Shot = {
  file: string;
  path: string;
  night?: boolean;
  signedIn?: boolean;
  newAccount?: boolean;
  sent?: boolean;
  account?: boolean;
  phone?: boolean;
  userAgent?: string;
  /** A button to press before the shot, by its exact name. */
  press?: string;
};

const FIREFOX = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:145.0) Gecko/20100101 Firefox/145.0";
const SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15";
const SHOTS: Shot[] = [
  { file: "styleguide", path: "/dev/styleguide" },
  { file: "styleguide-night", path: "/dev/styleguide", night: true },
  { file: "home-sample", path: "/dev/styleguide/home" },
  { file: "home-sample-night", path: "/dev/styleguide/home", night: true },
  { file: "home-sample-new", path: "/dev/styleguide/home?state=new" },
  { file: "games-sample", path: "/dev/styleguide/games" },
  { file: "team-sample", path: "/dev/styleguide/team" },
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
  { file: "use-chrome-firefox", path: "/sign-in", userAgent: FIREFOX },
  { file: "sign-in-safari", path: "/sign-in", userAgent: SAFARI },
  { file: "phone-sign-in", path: "/dev/styleguide/sign-in?variant=phone", phone: true },
  { file: "phone-continue", path: "/dev/styleguide/continue", phone: true },
  { file: "phone-home", path: "/dev/styleguide/phone-home", phone: true },
  { file: "continue-email", path: "/dev/styleguide/sign-in/email?kind=continue" },
  { file: "welcome", path: "/welcome", newAccount: true },
  { file: "welcome-sample-google", path: "/dev/styleguide/welcome" },
  { file: "welcome-invite", path: "/dev/styleguide/welcome?invite=1" },
  { file: "how-heard", path: "/dev/styleguide/how-heard" },
  // Live board mockups (Phase 5): every sport's layouts, resting and with two tiles open,
  // then the menu, the end check, the one-time picker, the post-game page and the team page.
  ...(
    [
      ["basketball", ["a", "b", "c"]],
      ["football", ["a", "b", "c"]],
      ["volleyball", ["a"]],
      ["baseball", ["a"]],
      ["hockey", ["a"]],
    ] as const
  ).flatMap(([sport, layouts]) =>
    layouts.flatMap((layout) =>
      ["rest", "open"].map((state) => ({
        file: `live-board-${sport}-${layout}-${state}`,
        path: `/dev/styleguide/live-board?sport=${sport}&layout=${layout}&state=${state}`,
      })),
    ),
  ),
  { file: "live-board-menu", path: "/dev/styleguide/live-board?sport=basketball&layout=c&state=open&menu=1" },
  { file: "live-board-end", path: "/dev/styleguide/live-board?sport=basketball&layout=c&state=open&end=1" },
  { file: "live-board-pick-basketball", path: "/dev/styleguide/live-board/pick?sport=basketball" },
  { file: "live-board-pick-football", path: "/dev/styleguide/live-board/pick?sport=football" },
  { file: "live-board-pick-hockey", path: "/dev/styleguide/live-board/pick?sport=hockey" },
  // The Post-Game Screen (SPEC; Jed, Dec 5) and each of its other looks.
  { file: "recap", path: "/dev/styleguide/recap" },
  { file: "recap-night", path: "/dev/styleguide/recap", night: true },
  { file: "recap-fix", path: "/dev/styleguide/recap?state=fix" },
  { file: "recap-fix-typed", path: "/dev/styleguide/recap?state=fix-typed" },
  { file: "recap-new", path: "/dev/styleguide/recap?state=new" },
  { file: "recap-empty", path: "/dev/styleguide/recap?state=empty" },
  { file: "recap-old", path: "/dev/styleguide/recap?state=old" },
  { file: "recap-roster-changed", path: "/dev/styleguide/recap?state=roster-changed" },
  { file: "team-info", path: "/dev/styleguide/team?state=team-info" },
  // Game-day emails (SPEC, Emails; Jed, Dec 6): each email as an email app draws it, the page that lists them, the unsubscribe page and Notifications.
  { file: "email-day-before", path: "/dev/styleguide/emails/day-before" },
  { file: "email-day-before-two", path: "/dev/styleguide/emails/day-before-two" },
  { file: "email-pre-game", path: "/dev/styleguide/emails/pre-game" },
  { file: "email-pre-game-two", path: "/dev/styleguide/emails/pre-game-two" },
  { file: "email-recap", path: "/dev/styleguide/emails/recap" },
  { file: "email-recap-two", path: "/dev/styleguide/emails/recap-two" },
  { file: "email-tip-1", path: "/dev/styleguide/emails/tip-1" },
  { file: "email-tip-2", path: "/dev/styleguide/emails/tip-2" },
  { file: "email-tip-3", path: "/dev/styleguide/emails/tip-3" },
  { file: "email-tip-4", path: "/dev/styleguide/emails/tip-4" },
  { file: "email-tip-5", path: "/dev/styleguide/emails/tip-5" },
  { file: "email-tip-6", path: "/dev/styleguide/emails/tip-6" },
  { file: "email-season-start", path: "/dev/styleguide/emails/season-start" },
  { file: "emails", path: "/dev/styleguide/emails" },
  { file: "unsubscribe-reminders", path: "/dev/styleguide/unsubscribe?kind=reminders" },
  { file: "unsubscribe-recaps", path: "/dev/styleguide/unsubscribe?kind=recaps" },
  { file: "unsubscribe-tips", path: "/dev/styleguide/unsubscribe?kind=tips" },
  { file: "unsubscribe-bad", path: "/dev/styleguide/unsubscribe?kind=bad" },
  { file: "profile-notifications", path: "/dev/styleguide/profile?section=Notifications" },
  // The booth-partner invite (item 3, Dec 6): the host's Invite page, the partner's Join page,
  // the invite email and the live board with a partner.
  ...["new", "email", "sent", "joined", "remove", "renew", "full", "ended"].map((state) => ({
    file: `invite-${state}`,
    path: `/dev/styleguide/invite?state=${state}`,
  })),
  { file: "invite-night", path: "/dev/styleguide/invite?state=joined", night: true },
  ...["signed-out", "signed-in", "no-name", "full", "ended", "removed", "bad"].map((state) => ({
    file: `join-${state}`,
    path: `/dev/styleguide/join?state=${state}`,
  })),
  { file: "join-night", path: "/dev/styleguide/join", night: true },
  { file: "join-phone", path: "/dev/styleguide/join?state=phone", phone: true },
  { file: "join-phone-signed-in", path: "/dev/styleguide/join?state=phone-in", phone: true },
  { file: "email-invite", path: "/dev/styleguide/emails/invite" },
  { file: "email-invite-no-name", path: "/dev/styleguide/emails/invite-no-name" },
  ...["joined", "left", "partner", "ended", "removed"].map((state) => ({ file: `live-partner-${state}`, path: `/dev/styleguide/live-partner?state=${state}` })),
  { file: "live-partner-night", path: "/dev/styleguide/live-partner?state=ended", night: true },
  // Launch-ready (items 5 to 7, Dec 6): the four pages, Profile's Account and Subscription, /admin's sample,
  // the recap's optional question, and the print footer switch.
  { file: "privacy-page", path: "/privacy" },
  { file: "terms-page", path: "/terms" },
  { file: "contact-page", path: "/contact" },
  { file: "about-page", path: "/about" },
  { file: "profile-account", path: "/dev/styleguide/profile?section=Account" },
  { file: "profile-account-delete", path: "/dev/styleguide/profile?section=Account", press: "Delete my account" },
  { file: "profile-subscription", path: "/dev/styleguide/profile?section=Subscription" },
  { file: "admin-sample", path: "/dev/styleguide/admin" },
  { file: "recap-question", path: "/dev/styleguide/recap" },
  { file: "print-pro", path: "/dev/styleguide/print?pro=1" },
];

test.skip(!name, "Set SCREENSHOTS=<folder name> to take screenshots.");

for (const shot of SHOTS) {
  test(`screenshot ${shot.file}`, async ({ browser }) => {
    // A browser of its own for each shot, so a shot can be Firefox, Safari or a phone.
    const context = await browser.newContext(shot.userAgent ? { userAgent: shot.userAgent } : {});
    const page = await context.newPage();
    const dir = `docs/screens/${name}`;
    mkdirSync(dir, { recursive: true });
    // A made-up address. Signing in again with it is fine: the account already exists.
    if (shot.signedIn) await signIn(page, "dana.reyes@example.com");
    // A new account each time, so Welcome (onboarding screen 1) is still there to see.
    if (shot.newAccount) await signIn(page, testEmail("screens"), { stayOnWelcome: true });
    const sizes: (readonly [number, number])[] = shot.phone
      ? [[390, 844]]
      : [
          [1280, 800],
          [1440, 900],
        ];
    for (const [width, height] of sizes) {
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
      if (shot.press) await page.getByRole("button", { name: shot.press, exact: true }).click();
      await page.addStyleTag({ content: "nextjs-portal{display:none!important}" });
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${dir}/${shot.file}-${width}.png` });
      if (width === 1440) await page.screenshot({ path: `${dir}/${shot.file}-full.png`, fullPage: true });
    }
    await context.close();
  });
}
