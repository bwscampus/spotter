import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import pg from "pg";
import data from "../lib/practice/basketball.json";
import { RECORDINGS } from "../playwright.config";
import { seedPractice } from "../scripts/seedPractice.mjs";
import { GRAY_CALLS, scoreGrays } from "./grayCall";
import { NO_DATABASE, hasDatabase, signIn, testEmail } from "./helpers";
import { mentionsIn, nameKey, scoreCall, type BoardEvent } from "./practiceCall";

// =============================================================================
// Voice on the live board (Phase 5, Jed, Dec 3), end to end: one of Jed's
// practice calls (e2e/fixtures/README.md) plays through Chromium's fake mic
// into the real live screen, the real Deepgram stream and the real matcher,
// against the made-up practice teams. Every tile that opens is recorded, brief
// ones too, and lined up with the names the script says (e2e/practiceCall.ts).
//
// Jed's rules: any wrong tile fails. Names caught is reported, and fails only
// when it drops more than 3 below the first run's count, saved in
// e2e/fixtures/voice-baseline.json. The silences recording also checks the
// "Not hearing anything" notice: it shows in each 90-second gap and goes the
// moment the call comes back.
//
// What goes gray is recorded too (Jed, Jan 1), and lined up with the stats and
// storylines the call says (e2e/grayCall.ts): any wrong gray fails.
//
// Each project (playwright.config.ts) plays one recording, in real time.
// =============================================================================

const ZONE = "America/Chicago";
test.use({ timezoneId: ZONE, viewport: { width: 1280, height: 800 } });

/** The three Dec 3 recordings are one script. */
const scriptOf = (recording: keyof typeof RECORDINGS) => readFileSync(`e2e/fixtures/${recording === "stats" ? "stats" : "basketball"}-call.txt`, "utf8");
const BASELINE: Partial<Record<keyof typeof RECORDINGS, number>> = JSON.parse(readFileSync("e2e/fixtures/voice-baseline.json", "utf8"));
/** Names caught may drop this far below the first run's count (Jed, Dec 3). */
const ALLOWED_DROP = 3;
/** At least this much of what a call says to gray must go gray (Jed, Jan 1). */
const GRAYS_CAUGHT = 0.85;

/** How long a 48 kHz, 16-bit mono WAV plays, in milliseconds. */
const playTime = (file: string) => Math.ceil(((statSync(file).size - 44) / (48_000 * 2)) * 1000);

test.describe("Voice", () => {
  test.skip(!hasDatabase(), NO_DATABASE);

  test("plays the practice call and opens the names it hears, and only those", async ({ page }, info) => {
    const recording = info.project.metadata.recording as keyof typeof RECORDINGS;
    test.skip(!recording, "Runs in the voice-* projects only (playwright.config.ts).");
    const length = playTime(RECORDINGS[recording]);
    test.setTimeout(length + 180_000);

    const email = await signIn(page, testEmail(`voice-${recording}`));
    // The local database (docs/DEV_NOTES.md) can stall when the page's queries meet the seeding's transaction.
    await page.waitForLoadState("networkidle");
    const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await db.connect();
    let teams: Record<string, string>;
    let names: Map<string, string>;
    try {
      const {
        rows: [{ id: owner }],
      } = await db.query("select id from users where email = $1", [email]);
      ({ teams } = await seedPractice(db, owner, data, { timeZone: ZONE }));
      const { rows } = await db.query<{ id: string; first_name: string; last_name: string }>(
        "select id, first_name, last_name from roster_players where owner_id = $1",
        [owner],
      );
      names = new Map(rows.map((p) => [p.id, nameKey({ first: p.first_name, last: p.last_name })]));
    } finally {
      await db.end();
    }

    // A live game on the built-in board, which has every player on it: no own boards, so no picker.
    await page.goto(`/games/start?home=${teams.falcons}&away=${teams.comets}`);
    // CI starts all three recordings at once on a cold dev server, which builds this page first: the address changes before the board is drawn.
    await expect(page).toHaveURL(/\/games\/[0-9a-f-]+\/live$/, { timeout: 60_000 });
    await expect(page.locator("main[aria-label=Board] [data-tile]").first()).toBeVisible({ timeout: 60_000 });
    await expect(page.locator("[data-live-board] footer")).toBeVisible();

    // Every tile opening and closing, and the notice coming and going, as the DOM changes.
    await page.evaluate(() => {
      const w = window as unknown as {
        voiceEvents: Array<{ kind: string; player: string; t: number }>;
        notice: Array<{ shown: boolean; t: number }>;
        grays: Array<{ who: string; what: string; t: number }>;
      };
      w.voiceEvents = [];
      w.notice = [];
      const board = document.querySelector("main[aria-label=Board]")!;
      new MutationObserver((changes) => {
        for (const change of changes) {
          const tile = change.target as HTMLElement;
          if (!tile.dataset.tile || !tile.dataset.player) continue;
          const open = tile.hasAttribute("data-open");
          if (open === (change.oldValue !== null)) continue;
          w.voiceEvents.push({ kind: open ? "open" : "close", player: tile.dataset.player, t: performance.now() });
        }
      }).observe(board, { subtree: true, attributes: true, attributeFilter: ["data-open"], attributeOldValue: true });
      // What goes gray, in order, as the board shows it.
      const root = document.querySelector("[data-live-board]")!;
      const label = (item: HTMLElement) => {
        const [kind, who, span, stat] = (item.dataset.item ?? "").split("|");
        if (kind === "stat") return { who, what: `${span} ${stat}` };
        if (item.dataset.check === "stat") return { who: item.closest<HTMLElement>("[data-player]")?.dataset.player ?? "", what: item.dataset.words ?? "" };
        if (kind === "team") return { who: "", what: `${who} ${span}` };
        return { who: "", what: (item.closest<HTMLElement>("[data-words]")?.dataset.words ?? item.textContent ?? "").replace(/\s+/g, " ").trim() };
      };
      w.grays = [];
      new MutationObserver((changes) => {
        for (const { target, oldValue } of changes) {
          const item = target as HTMLElement;
          if (oldValue === null && item.hasAttribute("data-done")) w.grays.push({ ...label(item), t: performance.now() });
        }
      }).observe(root, { subtree: true, attributes: true, attributeFilter: ["data-done"], attributeOldValue: true });
      const bar = document.querySelector("[data-live-board] footer")!;
      new MutationObserver(() => {
        const note = bar.querySelector<HTMLElement>("[data-not-hearing]");
        const shown = Boolean(note && !note.hidden);
        if (w.notice.at(-1)?.shown !== shown) w.notice.push({ shown, t: performance.now() });
      }).observe(bar, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden"] });
    });

    // Anything the page throws or logs as an error: a throw on the voice path would silently stop the board.
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(`${error.message}\n${error.stack ?? ""}`.slice(0, 1200)));
    page.on("console", (message) => {
      if (message.type() === "error") pageErrors.push(message.text().slice(0, 600));
    });

    // What Deepgram sends back, by message type, and how its sockets close: tells a quiet board from a quiet stream.
    const deepgram = { frames: {} as Record<string, number>, sent: 0, closes: [] as string[] };
    page.on("websocket", (socket) => {
      if (!socket.url().includes("deepgram")) return;
      socket.on("framesent", () => (deepgram.sent += 1));
      socket.on("framereceived", (frame) => {
        let type = "binary";
        if (typeof frame.payload === "string") {
          try {
            type = String((JSON.parse(frame.payload) as { type?: string }).type ?? "unknown");
          } catch {
            type = "text";
          }
        }
        deepgram.frames[type] = (deepgram.frames[type] ?? 0) + 1;
      });
      socket.on("socketerror", (error) => deepgram.closes.push(`error ${error}`));
      socket.on("close", () => deepgram.closes.push(`closed at ${Math.round(Date.now() / 1000)}`));
    });

    // The recording starts when the mic opens.
    const answered = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/deepgram/token", { timeout: 30_000 });
    await page.getByRole("button", { name: "Turn on mic" }).click();
    // The server says when it has no key. The words on the board are the announcer's, and say something else.
    const token = await answered;
    const refusal = token.ok() ? null : ((await token.json()) as { code?: string }).code;
    test.skip(refusal === "missing_key", "The dev server has no DEEPGRAM_API_KEY: the call can't be heard.");
    await expect(page.locator("[data-listening]")).toBeVisible({ timeout: 30_000 });
    const startedAt = await page.evaluate(() => performance.now());

    // The whole call, and a moment for its last result.
    await page.waitForTimeout(length + 6_000);

    // A full transcript line never widens the screen: the board stays inside the window (it once pushed the away team off).
    const spill = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth - window.innerWidth,
      board: document.querySelector("main[aria-label=Board]")!.getBoundingClientRect().right - window.innerWidth,
    }));
    expect(spill.page, "the page is wider than the window").toBeLessThanOrEqual(0);
    expect(spill.board, "the board runs past the window's right edge").toBeLessThanOrEqual(0);

    // Only the two lists: the window itself can't be sent back from the page.
    const { voiceEvents, notice, grays } = await page.evaluate(() => {
      const w = window as unknown as {
        voiceEvents?: Array<{ kind: "open" | "close"; player: string; t: number }>;
        notice?: Array<{ shown: boolean; t: number }>;
        grays?: Array<{ who: string; what: string; t: number }>;
      };
      return { voiceEvents: w.voiceEvents, notice: w.notice, grays: w.grays ?? [] };
    });
    // Missing lists mean the page reloaded and the observers went with it.
    expect(voiceEvents, "the board's observers were still there at the end (no reload)").toBeDefined();
    if (!voiceEvents || !notice) return;
    const events: BoardEvent[] = voiceEvents.map((e) => ({ kind: e.kind, player: names.get(e.player) ?? e.player }));
    const roster = data.teams.flatMap((team) => team.players.map((p) => ({ first: p.first_name, last: p.last_name })));
    const score = scoreCall(mentionsIn(scriptOf(recording), roster), events);
    const grayed = grays.map((g) => `${names.get(g.who) ?? g.who} ${g.what}`.trim());
    const grayScore = scoreGrays(GRAY_CALLS[recording], grayed);

    // For reading a failure: every tile event, seconds into the call, and what the matcher logged.
    const log = await page.evaluate(() => JSON.parse(localStorage.getItem("spotter.matchLog.v1") ?? "[]") as Array<Record<string, unknown>>);
    const timeline = voiceEvents.map((e) => `${((e.t - startedAt) / 1000).toFixed(1)}s ${e.kind} ${names.get(e.player) ?? e.player}`);
    const matcherLog = log.map((r) => [r.at, r.type, r.source, r.name, `"${String(r.word)}"`, r.score, r.cue ?? "", r.reason ?? ""].join(" "));

    const report = {
      recording,
      caught: score.caught,
      total: score.total,
      wrong: score.wrong.length,
      missed: score.missed,
      wrongTiles: score.wrong,
      baseline: BASELINE[recording] ?? null,
      pageErrors,
      deepgram,
      connection: await page.locator("[data-live-board] footer").innerText(),
      notice: notice.map((n) => `${((n.t - startedAt) / 1000).toFixed(1)}s ${n.shown ? "shown" : "hidden"}`),
      grays: { ...grayScore, timeline: grays.map((g, i) => `${((g.t - startedAt) / 1000).toFixed(1)}s ${grayed[i]}`) },
      timeline,
      matcherLog,
    };
    console.log(
      `[voice] ${recording}: caught ${score.caught} of ${score.total} names, ${score.wrong.length} wrong tiles${score.wrong.length ? ` (${score.wrong.join(", ")})` : ""}`,
    );
    console.log(`[voice] ${recording}: grayed ${grayScore.caught} of ${grayScore.total} lines, ${grayScore.wrong.length} wrong grays`);
    mkdirSync("test-results", { recursive: true });
    writeFileSync(`test-results/voice-${recording}.json`, `${JSON.stringify(report, null, 2)}\n`);
    info.annotations.push({ type: "voice", description: `${recording}: caught ${score.caught}/${score.total}, wrong ${score.wrong.length}` });

    // Jed: any wrong tile fails. Soft, so the notice checks below still run and report.
    expect.soft(score.wrong, "tiles opened for players who weren't said").toEqual([]);
    expect.soft(grayScore.wrong, "went gray, and wasn't said").toEqual([]);
    if (recording === "stats") expect.soft(grayScore.caught / grayScore.total, `missed: ${grayScore.missed.join("; ")}`).toBeGreaterThanOrEqual(GRAYS_CAUGHT);
    const floor = BASELINE[recording];
    if (floor !== undefined)
      expect.soft(score.caught, `names caught dropped more than ${ALLOWED_DROP} below the first run's ${floor}`).toBeGreaterThanOrEqual(floor - ALLOWED_DROP);

    if (recording === "silences") {
      // Two 90-second gaps (e2e/fixtures/README.md): the notice shows in each, 75 seconds in, and goes when the call comes back.
      const spans: number[] = [];
      for (let i = 0; i < notice.length - 1; i++) if (notice[i].shown && !notice[i + 1].shown) spans.push(notice[i + 1].t - notice[i].t);
      const firstShown = notice.find((n) => n.shown);
      expect(spans.length, "the notice showed and went away once per gap").toBeGreaterThanOrEqual(2);
      // 90 - 75 = 15 seconds on screen, give or take the words either side and the once-a-second check.
      for (const span of spans.slice(0, 2)) {
        expect(span).toBeGreaterThan(8_000);
        expect(span).toBeLessThan(25_000);
      }
      // The first gap starts 42 seconds in, so the notice can't come before about two minutes.
      expect(firstShown!.t - startedAt).toBeGreaterThan(100_000);
    } else {
      // The other calls never go 75 seconds without words.
      expect(notice.filter((n) => n.shown)).toEqual([]);
    }

    // End game: the recap shows what the board counted (Jed, Dec 5). Every tile the call opened is in "tiles shown",
    // and the five names said most are listed.
    await page.getByRole("button", { name: "End game" }).click();
    await page.getByRole("dialog", { name: "End this game?" }).getByRole("button", { name: "End game" }).click();
    await expect(page).toHaveURL(/\/recap$/);
    await expect(page.getByRole("region", { name: "Names said most" }).getByRole("listitem")).toHaveCount(5);
    const shown = Number((await page.getByText(/tiles? shown/).innerText()).replace(/\D/g, ""));
    // The observer can miss a tile that opened and closed in one breath; the board's own count can't.
    expect(shown, "tiles shown on the recap").toBeGreaterThanOrEqual(voiceEvents.filter((e) => e.kind === "open").length);
    expect(shown).toBeGreaterThan(0);
  });
});
