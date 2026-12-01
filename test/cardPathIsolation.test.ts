import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// =============================================================================
// The card path must not be able to be dragged into anything slow or remote.
//
// The modules that put a name on screen import nothing that does network or
// storage work, so there is nothing for a network error, a timeout or a bad
// reply to reach them through. Live stats from the announcer's voice is gone
// (Nov 29, docs/SPEC.md section 13); its folders stay forbidden so they can
// never come back into the card path. lib/replay/ is the tests' card replay.
//
// A source read rather than a runtime check, because the thing being asserted
// is about the shape of the dependency graph rather than about any one call.
// The live screen is in CARD_PATH, and its handleResults has its own
// no-await, no-fetch, no-storage assertions below.
// =============================================================================

const CARD_PATH = [
  "lib/matching/SpotterEngine.ts",
  "lib/matching/matcher.ts",
  "lib/matching/numbers.ts",
  "lib/matching/resolveJersey.ts",
  "lib/matching/jerseySound.ts",
  "lib/matching/matchLog.ts",
  // Build phase 2: the board. What opens a box (the writer), the box itself,
  // and the pure logic that decides where every box goes.
  "components/board/boardWriter.ts",
  "components/board/GameBoard.tsx",
  "components/board/BoardHalves.tsx",
  "components/board/LBox.tsx",
  "lib/board/flip.ts",
  "lib/board/layout.ts",
  "lib/board/positions.ts",
  "lib/board/boardPlayer.ts",
  "lib/board/boardGame.ts",
  "lib/board/teamColor.ts",
  "lib/rosters/buildWatchlist.ts",
  "lib/watchlist.ts",
  // The card's text, held to the card path's rule: lib/cards/ imports
  // nothing that does I/O.
  "lib/cards/cardPlayer.ts",
  "lib/cards/lines.ts",
  "lib/cards/limits.ts",
  "lib/cards/statKeys.ts",
  "lib/cards/playerKey.ts",
  "lib/cards/cardFace.ts",
  // Nov 15: the scoring words and scoring row.
  "lib/cards/factLayout.ts",
  "lib/cards/scoringKeywords.ts",
  // Which ink reads on a team's colour.
  "lib/game/colors.ts",
  // The live screen: the socket, handleResults, and the hand-off to the board.
  "components/live/LiveScreen.tsx",
  "lib/afterPaint.ts",
  // Nov 15: what a scoring word said beside a name turns a card to. Synchronous, no storage.
  "lib/game/scoringCue.ts",
  // Nov 15, booth partners: the merge of this mic's cards and the partners',
  // the bridge's interface, and the card events' shape. Pure; the network
  // side (lib/booth/link.ts) is FORBIDDEN below and handed in.
  "lib/game/boothScreen.ts",
  "lib/game/boothBridge.ts",
  "lib/booth/wire.ts",
];

const LIVE_SCREEN = "components/live/LiveScreen.tsx";

// The team panel (Oct 28, docs/PANEL_SPEC.md) too: it is built where live
// stats meets the live screen and handed in, never imported by the card path.
// Booth partners (Nov 15): the live connection, the booth's controls and the
// server are built in the composition root and handed in, like the panel.
const FORBIDDEN = [
  "lib/plays/",
  "lib/livestats/",
  "components/livestats/",
  "lib/replay/",
  "components/panel/",
  "lib/booth/link.ts",
  "lib/booth/savedLink.ts",
  "components/booth/",
  "lib/server/",
];

const ROOT = fileURLToPath(new URL("../", import.meta.url));

function source(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

/**
 * Every module a file names, in any quotes: after a `from` (type-only imports
 * included), a bare `import "x"`, a dynamic `import("x")` and a `require("x")`.
 */
const IMPORT_FORMS = [
  /\bfrom\s+(["'])([^"']+)\1/g,
  /(?:^|[;\s])import\s+(["'])([^"']+)\1/g,
  /\bimport\s*\(\s*(["'`])([^"'`]+)\1\s*\)/g,
  /\brequire\s*\(\s*(["'`])([^"'`]+)\1\s*\)/g,
];

function specifiersIn(text: string): string[] {
  return [...new Set(IMPORT_FORMS.flatMap((form) => [...text.matchAll(form)].map((match) => match[2])))];
}

function importsOf(path: string): string[] {
  return specifiersIn(source(path));
}

describe("the import walker", () => {
  // Pre-launch audit M8: it used to see only `from "x"`, so any other way in was invisible.
  it("sees every way a file can name a module", () => {
    const text = [
      `import { a } from "@/lib/one";`,
      `import type { B } from '@/lib/two';`,
      `import "@/lib/three";`,
      `import './four';`,
      `const five = await import("@/lib/livestats/five");`,
      `const six = import('@/lib/plays/six');`,
      "const seven = require(`@/lib/replay/seven`);",
      `const eight = require("../eight");`,
      `export { nine } from "@/lib/nine";`,
    ].join("\n");
    expect(specifiersIn(text).sort()).toEqual(
      [
        "@/lib/one",
        "@/lib/two",
        "@/lib/three",
        "./four",
        "@/lib/livestats/five",
        "@/lib/plays/six",
        "@/lib/replay/seven",
        "../eight",
        "@/lib/nine",
      ].sort(),
    );
  });

  it("does not take the word import inside a sentence for an import", () => {
    expect(specifiersIn(`// the "important" thing\nconst text = "imports nothing";`)).toEqual([]);
  });
});

/** A repo-relative file for a local specifier, or null for a package. */
function resolveLocal(fromPath: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) base = specifier.slice(2);
  else if (specifier.startsWith(".")) base = normalize(join(dirname(fromPath), specifier));
  else return null;

  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    if (/\.tsx?$/.test(candidate) && existsSync(join(ROOT, candidate))) return candidate;
  }
  // A local import that does not resolve is itself a finding: return the bare
  // path so the forbidden check still sees where it points.
  return base;
}

function isForbidden(path: string): boolean {
  return FORBIDDEN.some((prefix) => path.startsWith(prefix));
}

/**
 * Every local file reachable from the roots, and how it got there. The walk
 * stops at anything `stop` says, so a leak is reported where it enters rather
 * than followed through.
 */
function reachable(roots: string[] = CARD_PATH, stop: (path: string) => boolean = isForbidden): Map<string, string> {
  const seen = new Map<string, string>(roots.map((path) => [path, "(root)"]));
  const queue = [...roots];
  while (queue.length > 0) {
    const path = queue.shift()!;
    for (const specifier of importsOf(path)) {
      const target = resolveLocal(path, specifier);
      if (target === null || seen.has(target)) continue;
      seen.set(target, path);
      if (!stop(target) && existsSync(join(ROOT, target))) queue.push(target);
    }
  }
  return seen;
}

describe("the card path", () => {
  for (const path of CARD_PATH) {
    it(`${path} exists`, () => {
      expect(existsSync(join(ROOT, path))).toBe(true);
    });

    it(`${path} does not import plays or live stats`, () => {
      const imports = importsOf(path);
      expect(imports.filter((specifier) => specifier.includes("plays/"))).toEqual([]);
      expect(imports.filter((specifier) => specifier.includes("livestats/"))).toEqual([]);
      expect(imports.filter((specifier) => specifier.includes("replay/"))).toEqual([]);
    });
  }

  it("reaches neither plays nor live stats through anything it imports", () => {
    const leaks = [...reachable()]
      .filter(([path]) => isForbidden(path))
      .map(([path, importer]) => `${importer} -> ${path}`);
    expect(leaks).toEqual([]);
  });

  // The walk is only worth something if it walks: it must get past the roots.
  // lib/cards/ is pure: numbers and strings in, strings out. Nothing in it may
  // reach the network, the DOM or React, or the card path would inherit it.
  it("keeps lib/cards/ free of React, Supabase and fetch", () => {
    for (const path of CARD_PATH.filter((file) => file.startsWith("lib/cards/"))) {
      const text = source(path);
      expect(importsOf(path).filter((specifier) => /react|supabase|next\//.test(specifier))).toEqual([]);
      expect(text).not.toMatch(/\bfetch\(|\bawait\b|localStorage|document\./);
    }
  });

  it("follows imports beyond the listed files", () => {
    const found = reachable();
    expect(found.has("lib/rosters/jerseyForms.ts")).toBe(true);
    // Through the live screen, into what it runs after paint.
    expect(found.has("lib/log/gameLog.ts")).toBe(true);
    expect(found.has("lib/game/calledGames.ts")).toBe(true);
  });
});

// =============================================================================
// And the other direction (G3): live stats may not reach the engine or the
// code that puts cards up. It supplies text; it never calls NameDisplay.show(),
// never runs the matcher, and never touches the live screen's card writes.
// lib/cards/ is the one place both sides meet.
// =============================================================================

/**
 * The live page's composition root: it builds the team panel and the booth's
 * connection and hands them to the live screen.
 */
const COMPOSITION_ROOT = "components/game/LiveNamesGame.tsx";

describe("the composition root", () => {
  it("meets the live screen in exactly one place, which adds nothing but the wiring", () => {
    const imports = importsOf(COMPOSITION_ROOT);
    expect(imports).toContain("@/components/live/LiveScreen");
    // The engine, the board and the matcher are the live screen's business, never this file's.
    expect(imports.filter((specifier) => /matching\/|components\/board|deepgram\//.test(specifier))).toEqual([]);
    const importers = [...reachable(["app/games/[id]/live/page.tsx"], () => false)]
      .filter(([, importer]) => importer !== "(root)")
      .filter(([path]) => path === LIVE_SCREEN)
      .map(([, importer]) => importer);
    expect(importers).toEqual([COMPOSITION_ROOT]);
  });
});

// =============================================================================
// The board's logic (build phase 2): pure, like lib/cards/. Players in, a
// layout out. Nothing in lib/board/ may reach the network, storage or the page.
// =============================================================================

const BOARD_LOGIC = readdirSync(join(ROOT, "lib/board"))
  .filter((file) => file.endsWith(".ts"))
  .map((file) => `lib/board/${file}`);

describe("the board's logic", () => {
  it("has files to check", () => {
    expect(BOARD_LOGIC).toContain("lib/board/layout.ts");
    expect(BOARD_LOGIC).toContain("lib/board/flip.ts");
  });

  it("never fetches, waits, touches storage or the page", () => {
    for (const path of BOARD_LOGIC) expect(source(path), path).not.toMatch(/\bfetch\(|\bawait\b|\basync\b|localStorage|sessionStorage|indexedDB|document\./);
  });

  it("imports no component and nothing from the server", () => {
    for (const path of BOARD_LOGIC) {
      expect(importsOf(path).filter((specifier) => /components\/|lib\/server\//.test(specifier)), path).toEqual([]);
    }
  });
});

// =============================================================================
// handleResults: the hot path. Matching is synchronous and the card is written
// into the DOM before anything else happens. Everything else (the browser log,
// the counts, analytics, React state) waits for afterPaint.
// =============================================================================

/** The text of a `const name = (...) => { ... }` in the live screen, up to the next top-level const. */
function liveFunction(name: string): string {
  const text = source(LIVE_SCREEN);
  const start = text.indexOf(`  const ${name} = `);
  expect(start, `${name} not found in ${LIVE_SCREEN}`).toBeGreaterThan(-1);
  const end = text.indexOf("\n  const ", start + 1);
  return text.slice(start, end === -1 ? undefined : end);
}

describe("handleResults", () => {
  const body = liveFunction("handleResults");
  const paint = body.indexOf("afterPaint(");
  const beforePaint = body.slice(0, paint);

  it("is the function the Deepgram stream calls", () => {
    expect(source(LIVE_SCREEN)).toMatch(/useDeepgramStream\(\{[\s\S]*?onResults: handleResults/);
  });

  it("has no await, no fetch, no storage and no Supabase in it", () => {
    expect(body).not.toMatch(/\bawait\b|\basync\b/);
    expect(body).not.toMatch(/\bfetch\(/);
    expect(body).not.toMatch(/localStorage|sessionStorage|indexedDB/i);
    expect(body).not.toMatch(/supabase|createClient/i);
    // This repo's server calls go through lib/apiClient.ts api(), which is a fetch.
    expect(body).not.toMatch(/\bapi\(|apiClient/);
  });

  it("runs the engine and writes the cards before it waits for paint", () => {
    expect(paint).toBeGreaterThan(-1);
    expect(beforePaint).toMatch(/engine\.process\(/);
    expect(beforePaint).toMatch(/showPlayers\(/);
  });

  it("never writes the log, counts or analytics itself: only from inside afterPaint", () => {
    // Nothing that records anything is called on the way to the card.
    expect(beforePaint).not.toMatch(/logWriter|\.push\(|bump\(|writeLiveCounts|track\(|set[A-Z]\w*\(/);
    // In the whole body the log is reached only through afterResult...
    expect(body).not.toMatch(/logWriter|writeLiveCounts|track\(/);
    // ...and afterResult is called only from inside the afterPaint callback.
    expect(body.indexOf("afterResult(")).toBeGreaterThan(paint);
  });

  it("afterResult, where the log is written, is called from nowhere but handleResults' afterPaint", () => {
    const text = source(LIVE_SCREEN);
    const calls = [...text.matchAll(/afterResult\(/g)].length;
    // The definition's own "afterResult = (" does not match; one call site remains.
    expect(calls).toBe(1);
    expect(liveFunction("afterResult")).toMatch(/logWriter\(\)/);
  });

  it("afterPaint is the real one, from lib/afterPaint", () => {
    expect(importsOf(LIVE_SCREEN)).toContain("@/lib/afterPaint");
  });
});

// =============================================================================
// Booth partners (Nov 15): a partner's card event is the hot path's other
// door. It is placed and written the way the engine's are, synchronously,
// and logged after paint. The merge itself (lib/game/boothScreen.ts) is held
// to the engine's rule: no await, no fetch, no storage.
// =============================================================================

describe("handleRemote, the partners' cards", () => {
  // Comments out: the comment above handleResults, which the slice runs into, says "no await".
  const body = withoutComments(liveFunction("handleRemote"));
  const paint = body.indexOf("afterPaint(");
  const beforePaint = body.slice(0, paint);

  it("is what the booth's messages reach", () => {
    expect(source(LIVE_SCREEN)).toMatch(/handleRemote\(message\.from, message\)/);
  });

  it("has no await, no fetch and no storage in it", () => {
    expect(body).not.toMatch(/\bawait\b|\basync\b/);
    expect(body).not.toMatch(/\bfetch\(/);
    expect(body).not.toMatch(/localStorage|sessionStorage|indexedDB/i);
    expect(body).not.toMatch(/\bapi\(|apiClient/);
  });

  it("writes the cards before paint and records nothing until after it", () => {
    expect(paint).toBeGreaterThan(-1);
    expect(beforePaint).toMatch(/showPlayers\(/);
    expect(beforePaint).not.toMatch(/logWriter|\.push\(|bump\(|writeLiveCounts|track\(|set[A-Z]\w*\(|\.send\(/);
  });

  it("never sends to the partners from handleResults before paint", () => {
    const results = liveFunction("handleResults");
    expect(results.slice(0, results.indexOf("afterPaint("))).not.toMatch(/\.send\(/);
  });

  it("the merge is synchronous and never reaches the network or storage", () => {
    const text = withoutComments(source("lib/game/boothScreen.ts"));
    expect(text).not.toMatch(/\bawait\b|\basync\b|\bfetch\(|localStorage|sessionStorage|indexedDB|Date\.now\(/);
    expect(importsOf("lib/game/boothScreen.ts").filter((specifier) => /booth\/link|server\/|\/log\//.test(specifier))).toEqual([]);
  });
});


// =============================================================================
// SpotterEngine.process and everything it calls: every file under lib/matching/
// is held to the hot path's rule, not just handleResults (pre-launch audit M8).
// Comments are stripped first, so a sentence about fetch is not a fetch.
// =============================================================================

function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

describe("the engine, every file in lib/matching/", () => {
  const files = readdirSync(join(ROOT, "lib/matching"))
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => `lib/matching/${file}`);

  it("has files to check, the engine among them", () => {
    expect(files).toContain("lib/matching/SpotterEngine.ts");
    expect(files).toContain("lib/matching/matcher.ts");
    expect(files.length).toBeGreaterThan(5);
  });

  // V2's match log keeps rows in localStorage, which V3 never calls (V3's log
  // is lib/log/). It cannot be edited (G1), so it is held to something
  // stronger: no file in lib/matching/ and not the live screen may import
  // anything from it but types, so none of its storage can run there.
  const STORAGE_EXEMPT = "lib/matching/matchLog.ts";

  it("lets nothing on the card path import matchLog.ts but its types", () => {
    for (const path of [...files, LIVE_SCREEN]) {
      const valueImports = [...source(path).matchAll(/import\s+(?!type\b)[^;]*?from\s+["']([^"']*matchLog)["']/g)].map((match) => match[1]);
      expect(valueImports, path).toEqual([]);
      expect(source(path), path).not.toMatch(/(?:import|require)\s*\(\s*["'`][^"'`]*matchLog/);
    }
  });

  for (const path of files.filter((file) => file !== STORAGE_EXEMPT)) {
    it(`${path} has no await, no fetch, no storage, no IndexedDB and no Supabase`, () => {
      const text = withoutComments(source(path));
      expect(text).not.toMatch(/\bawait\b|\basync\b/);
      expect(text).not.toMatch(/\bfetch\(/);
      expect(text).not.toMatch(/localStorage|sessionStorage|indexedDB/i);
      expect(text).not.toMatch(/supabase|createClient/i);
      expect(text).not.toMatch(/\bapi\(|apiClient/);
      expect(importsOf(path).filter((specifier) => /supabase|livestats\/|plays\/|replay\/|\/log\//.test(specifier))).toEqual([]);
    });
  }
});

// =============================================================================
// The board writer: the DOM writes on the hot path. Hidden flags, data-
// attributes and a few style writes on elements that already exist. No layout
// read, which would force the browser to lay the page out mid-result, and no
// element created. Every box and overlay is drawn before the mic turns on.
// =============================================================================

const WRITER = "components/board/boardWriter.ts";

const LAYOUT_READ =
  /getBoundingClientRect|getClientRects|offset(Width|Height|Top|Left)|client(Width|Height|Top|Left)|scroll(Width|Height|Top|Left)|getComputedStyle|innerText|measureText/;
const MAKES_ELEMENTS = /createElement|cloneNode|innerHTML|outerHTML|insertAdjacent|appendChild|append\(|prepend\(|replaceChildren|insertBefore/;

/** The text of one method of the writer, up to the next method. */
function writerMethod(name: string): string {
  const text = source(WRITER);
  const start = text.search(new RegExp(`\\n  (private )?${name}\\(`));
  expect(start, `${name} not found in the board writer`).toBeGreaterThan(-1);
  const end = text.indexOf("\n  }\n", start);
  return text.slice(start, end);
}

describe("the board writes", () => {
  it("the whole writer reads no layout, creates no element, and never waits or stores", () => {
    const text = source(WRITER);
    expect(text).not.toMatch(LAYOUT_READ);
    expect(text).not.toMatch(MAKES_ELEMENTS);
    expect(text).not.toMatch(/\bawait\b|\basync\b|localStorage|sessionStorage|indexedDB|fetch\(/);
    // No React in it at all: nothing here can ask for a render.
    expect(importsOf(WRITER).filter((specifier) => /^react/.test(specifier))).toEqual([]);
  });

  it("looks the page up only once, when it is made: never while opening a box", () => {
    for (const name of ["show", "turn", "flip", "paint", "spotFor", "onBoard", "turnOver", "showLayer", "tickPractice", "writePractice"]) {
      expect(writerMethod(name), name).not.toMatch(/querySelector|getElementById|getElementsBy/);
    }
  });

  it("the box draws its overlay hidden and ready, so opening it draws nothing", () => {
    const box = source("components/board/LBox.tsx");
    expect(box).toContain('data-overlay=""');
    expect(box).toContain("hidden={floating}");
    // Both name styles and both line orders are already there; the writer only picks one.
    expect(box).toContain("group-data-[dupe=true]:hidden");
    expect(box).toContain("group-data-[view=scoring]:hidden");
    expect(box).not.toMatch(LAYOUT_READ);
    expect(box).not.toMatch(/useState|useEffect/);
  });

  it("the live screen hands the board keys, and the board hands them to the writer", () => {
    expect(source(LIVE_SCREEN)).toContain("boardRef.current?.show(keys, viewOf, namedKeys);");
    expect(source("components/board/GameBoard.tsx")).toContain("show: (keys, views, named) => writer.current?.show(keys, views, named),");
  });

  it("nothing inside the board animates: no transition, animation or pulse class in any board file", () => {
    for (const file of readdirSync(join(ROOT, "components/board"))) {
      expect(source(`components/board/${file}`), file).not.toMatch(/\btransition-|\btransition:|\banimate-|\banimation:|\bduration-\d|@keyframes/);
    }
  });
});
