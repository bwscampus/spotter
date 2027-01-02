import { expect, type Page, type WebSocketRoute } from "@playwright/test";

// Checks shared by the browser tests.

/** Visible text elements whose computed size is under 18px. */
export async function smallText(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll("body *")]
      .filter((el) => {
        if (el.closest("script, style, nextjs-portal")) return false;
        // Drawn pictures (the landing page's loops and paper collage, marked data-picture and hidden from
        // screen readers): their labels are part of the drawing, not text to read (DECISIONS, Dec 3).
        if (el.closest("[data-picture]")) return false;
        const hasText = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim());
        const rect = el.getBoundingClientRect();
        // The prep board, its rail, its strip of games and an uploaded board go down to 13px (Jed, Dec 21 and 26); everything else to 18.
        const floor = el.closest(".pb, .pb-rail, .pb-games, .yb") ? 13 : 18;
        return hasText && rect.width > 0 && rect.height > 0 && parseFloat(getComputedStyle(el).fontSize) < floor;
      })
      .map((el) => `${el.tagName} ${getComputedStyle(el).fontSize} "${el.textContent?.trim().slice(0, 30)}"`),
  );
}

/** How far the page scrolls sideways (0 or less: not at all). */
export async function sideScroll(page: Page): Promise<number> {
  // clientWidth, not innerWidth: a phone zooms out to fit what's too wide, and innerWidth grows with it.
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

/** Words drawn over other words inside `selector`: "Badgers | Yes" for each pair. */
export async function textOnText(page: Page, selector: string): Promise<string[]> {
  return page.locator(selector).evaluateAll((roots) =>
    roots.flatMap((root) => {
      const words: { text: string; box: DOMRect }[] = [];
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const node = walk.currentNode;
        const text = node.textContent?.trim();
        if (!text || node.parentElement?.closest(".sr-only")) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const box of range.getClientRects()) if (box.width > 1) words.push({ text, box });
      }
      return words.flatMap((a, i) =>
        words
          .slice(i + 1)
          .filter(
            (b) =>
              a.text !== b.text &&
              Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 2 &&
              Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 6,
          )
          .map((b) => `${a.text} | ${b.text}`),
      );
    }),
  );
}

/** Sign-in tests need the app's database (CLAUDE.md, Local database). */
export const NO_DATABASE = "DATABASE_URL is not set: point it at a migrated database (CLAUDE.md, Local database).";
export const hasDatabase = () => Boolean(process.env.DATABASE_URL?.trim());

/** A fresh, made-up address for one test: never a real person's. */
export function testEmail(label: string): string {
  return `e2e-${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

/** The newest sign-in link the test server wrote for this address (playwright.config.ts, EMAIL_OUTBOX). */
export async function linkFor(
  email: string,
  kind: "sign-in" | "continue" | "invite" | "day_before" | "pre_game" | "recap" | "tip" | "season" = "sign-in",
): Promise<string> {
  const { existsSync, readFileSync } = await import("node:fs");
  const EMAIL_OUTBOX = (await import("node:path")).resolve("test-results/email-outbox.jsonl");
  for (let i = 0; i < 50; i++) {
    if (existsSync(EMAIL_OUTBOX)) {
      const lines = readFileSync(EMAIL_OUTBOX, "utf8").trim().split("\n").filter(Boolean);
      const mine = lines
        .map((l) => JSON.parse(l) as { kind?: string; to: string; url: string })
        .filter((m) => m.to.toLowerCase() === email.toLowerCase() && (m.kind ?? "sign-in") === kind);
      if (mine.length) return mine[mine.length - 1].url;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No ${kind} link was written for ${email}.`);
}

/** Asks for a link on the Sign-In screen (already open) and waits for "Check your email". */
export async function requestLink(page: Page, email: string): Promise<string> {
  const send = page.getByRole("button", { name: "Send me a sign-in link" });
  // The buttons wait for the page to be ready (SignInForm): so does the test.
  await expect(send).toBeEnabled();
  await page.getByLabel("Your email", { exact: true }).fill(email);
  await send.click();
  await page.getByRole("heading", { name: "Check your email" }).waitFor();
  return linkFor(email);
}

/**
 * How long a sign-in step waits to land on the next page. Its save, then the
 * page, may be the dev server's first visit there, compiled on the spot: on
 * CI four workers start at once and the first ones through compile /welcome
 * and /home together, well past the 5-second default (the voice projects
 * timed out here, Dec 4-5).
 */
const NEXT_PAGE = { timeout: 30_000 };

/** On Welcome (onboarding screen 1), presses Not now (or Continue) and waits to leave it. */
export async function passWelcome(
  page: Page,
  button: "Not now" | "Continue" = "Not now",
  { stayOnHowHeard = false, stayOnPractice = false, stayOnRoster = false } = {},
): Promise<void> {
  await expect(page).toHaveURL(/\/welcome(\?|$)/);
  const press = page.getByRole("button", { name: button, exact: true });
  // The buttons wait for the page to be ready (WelcomeForm): so does the test.
  await expect(press).toBeEnabled();
  await press.click();
  await expect(page).not.toHaveURL(/\/welcome(\?|$)/, NEXT_PAGE);
  // Continue goes on to screen 2, Not now to the practice step: Not now and Skip there too, unless the test wants it.
  if (!stayOnHowHeard && new URL(page.url()).pathname === "/welcome/how-heard") await passHowHeard(page, { stayOnPractice, stayOnRoster });
  else await passPracticeAndRoster(page, { stayOnPractice, stayOnRoster });
}

/** The practice step's Skip, then screen 3's Not now, each unless the test stays there. */
async function passPracticeAndRoster(page: Page, { stayOnPractice = false, stayOnRoster = false } = {}): Promise<void> {
  if (stayOnPractice) return;
  if (new URL(page.url()).pathname === "/welcome/practice") await passPractice(page);
  if (!stayOnRoster && new URL(page.url()).pathname === "/welcome/roster") await passRoster(page);
}

/** The practice step (Jed, Dec 6): Skip. */
export async function passPractice(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/welcome\/practice(\?|$)/);
  // Skip stays above our mic screen, which opens over the board.
  const skip = page.getByRole("button", { name: "Skip", exact: true });
  await expect(skip).toBeEnabled();
  await skip.click();
  await expect(page).not.toHaveURL(/\/welcome\/practice/, NEXT_PAGE);
}

/** Onboarding screen 2 (how they heard about us): Not now, then the practice step's Skip and screen 3's Not now unless the test stays. */
export async function passHowHeard(page: Page, { stayOnPractice = false, stayOnRoster = false } = {}): Promise<void> {
  await expect(page).toHaveURL(/\/welcome\/how-heard(\?|$)/);
  const notNow = page.getByRole("button", { name: "Not now", exact: true });
  await expect(notNow).toBeEnabled();
  await notNow.click();
  await expect(page).not.toHaveURL(/\/welcome\/how-heard/, NEXT_PAGE);
  await passPracticeAndRoster(page, { stayOnPractice, stayOnRoster });
}

/** Onboarding screen 3 (the first roster): Not now. */
export async function passRoster(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/welcome\/roster(\?|$)/);
  const notNow = page.getByRole("button", { name: "Not now", exact: true });
  await expect(notNow).toBeEnabled();
  await notNow.click();
  await expect(page).not.toHaveURL(/\/welcome/, NEXT_PAGE);
}

/**
 * Signs in with an emailed link, as a person would, and lands where the link
 * points. A new account meets Welcome first: Not now there and on screen 3
 * (screen 1's Not now skips screen 2), unless `stayOnWelcome`.
 */
export async function signIn(page: Page, email = testEmail("user"), { stayOnWelcome = false } = {}): Promise<string> {
  await page.goto("/sign-in");
  await page.goto(await requestLink(page, email));
  if (!stayOnWelcome && new URL(page.url()).pathname === "/welcome") await passWelcome(page);
  return email;
}

/**
 * A page's first tap on a player, again until the tile opens: a tap that lands before the page's code is running does nothing,
 * and on CI's dev server that takes a moment.
 */
export async function openTile(page: Page, name: string): Promise<void> {
  const open = page.getByRole("article", { name: `${name}, open` });
  await expect(async () => {
    if (!(await open.isVisible())) await page.getByRole("button", { name: `Open ${name}` }).click({ timeout: 1_000 });
    await expect(open).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
}

/**
 * Stands in for Deepgram, so a test can say words without a key or a real call:
 * the token and the socket are both answered here. `say` sends settled words
 * to the page as Deepgram would. Call it before the mic turns on.
 * `realTime`: words are timed by the clock, as they are on a call, for a test that says something before and after a click.
 */
export async function fakeDeepgram(page: Page, { realTime = false } = {}) {
  let opened = 0;
  let connections = 0;
  let socket: WebSocketRoute | null = null;
  let at = 0;
  let refusal: { status: number; json: unknown } | null = null;
  await page.route("**/api/deepgram/token", (route) => route.fulfill(refusal ?? { json: { accessToken: "e2e" } }));
  await page.routeWebSocket(/^wss:\/\/api\.deepgram\.com\//, (ws) => {
    socket = ws;
    at = 0;
    opened = Date.now();
    connections += 1;
    if (!realTime) return;
    // Deepgram answers about once a second in silence too. Without it the app takes the quiet for a dead connection
    // (STALL_TIMEOUT_MS) and connects again, and a line said in that gap is lost.
    const quiet = setInterval(() => {
      if (socket !== ws) return clearInterval(quiet);
      const start = (Date.now() - opened) / 1000 - 1;
      // Never about sound still to come: the page works out from these times what was said before a click.
      if (start < at) return;
      const results = { type: "Results", is_final: true, speech_final: false, start, duration: 1 };
      ws.send(JSON.stringify({ ...results, channel: { alternatives: [{ transcript: "", confidence: 0, words: [] }] } }));
    }, 1_000);
    ws.onClose(() => {
      clearInterval(quiet);
      if (socket === ws) socket = null;
    });
  });
  return {
    open: () => socket !== null,
    /** How many times the page has connected. */
    connections: () => connections,
    /** Every token asked for from now on is refused this way; null answers them again. */
    refuse: (how: { status: number; json: unknown } | null) => {
      refusal = how;
    },
    /** Deepgram hangs up. */
    drop: async () => {
      await socket?.close({ code: 1011 });
      socket = null;
    },
    say: (transcript: string) => {
      if (!socket) throw new Error("The page hasn't opened its Deepgram socket.");
      const long = transcript.split(" ").length * 0.3;
      const start = realTime ? Math.max(at, (Date.now() - opened) / 1000 - long) : at;
      const words = transcript.split(" ").map((word, i) => ({ word, start: start + i * 0.3, end: start + i * 0.3 + 0.25, confidence: 0.99 }));
      at = start + words.length * 0.3 + 1;
      const results = { type: "Results", is_final: true, speech_final: true, start, duration: at - start };
      socket.send(JSON.stringify({ ...results, channel: { alternatives: [{ transcript, confidence: 0.99, words }] } }));
    },
  };
}

/**
 * The practice data with its game moved to `days` from today in `timeZone`, and the date as Games shows it ("Dec 25").
 * The file's own game is on 2026-12-11; specs that need it still to come would fail once that day passed.
 */
export function upcomingPractice<T extends { matchup: { game_date: string } }>(data: T, timeZone: string, days = 14): { data: T; label: string } {
  const when = new Date(Date.now() + days * 86_400_000);
  const date = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(when);
  const label = new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" }).format(when);
  return { data: { ...data, matchup: { ...data.matchup, game_date: date } }, label };
}

/**
 * Text only partly shown inside `selector`: a box that hides what overflows it
 * has an edge crossing the letters, or it runs off the window. Text hidden
 * whole isn't counted: a board leaves out whole items when a box is full.
 */
export const cutWords = (page: Page, selector: string): Promise<string[]> =>
  page.evaluate((selector) => {
    const out: string[] = [];
    const walker = document.createTreeWalker(document.querySelector(selector)!, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      if (!node.textContent?.trim() || !el || el.closest(".sr-only, [hidden], svg")) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none") continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const lines = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
      const shown = lines.map((r) => ({ left: r.left, right: Math.min(r.right, innerWidth), top: r.top, bottom: r.bottom }));
      for (let box: Element | null = el; box && box !== document.documentElement; box = box.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(box);
        if (overflowX === "visible" && overflowY === "visible") continue;
        const edge = box.getBoundingClientRect();
        for (const r of shown) {
          r.left = Math.max(r.left, edge.left);
          r.right = Math.min(r.right, edge.right);
          r.top = Math.max(r.top, edge.top);
          r.bottom = Math.min(r.bottom, edge.bottom);
        }
      }
      const gone = shown.map((r) => r.right - r.left <= 1.5 || r.bottom - r.top <= 2.5);
      if (gone.every(Boolean)) continue;
      const cut = shown.some((r, i) => gone[i] || lines[i].width - (r.right - r.left) > 1 || lines[i].height - (r.bottom - r.top) > lines[i].height * 0.3);
      if (cut) out.push(node.textContent.trim().slice(0, 80));
    }
    return out;
  }, selector);

/**
 * Boxes placed against a table row, by their own text. Safari ignores
 * `position: relative` on a row, so there they stretch over the whole window
 * and take every click on it. Place them against a cell instead.
 */
export const placedOnRows = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll("tr *")) {
      if (![null, "::before", "::after"].some((part) => getComputedStyle(el, part).position === "absolute")) continue;
      let box: Element | null = getComputedStyle(el).position === "absolute" ? el.parentElement : el;
      while (box && getComputedStyle(box).position === "static") box = box.parentElement;
      if (box && getComputedStyle(box).display.startsWith("table-row")) out.push((el.textContent ?? "").trim().slice(0, 60));
    }
    return out;
  });
