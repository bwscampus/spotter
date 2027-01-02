import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// =============================================================================
// TECH_RULES rule 1, held by reading the source: mic, then Deepgram, then our
// matcher in the browser, then the board, with nothing on that path awaiting,
// fetching or touching storage. Rewritten for the new board (Phase 5, Dec 3)
// from the parked test of the same name (tag mvp-testrun2-final).
//
// A source read rather than a runtime check, because what is asserted is the
// shape of the code: which files the path can reach, and what the live
// screen's result handler does before the board is painted.
// =============================================================================

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const source = (path: string) => readFileSync(join(ROOT, path), "utf8");
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

/** The files a result passes through on its way to a tile. */
const VOICE_PATH = [
  "lib/live/voice.ts",
  "lib/live/scoringWords.ts",
  "lib/afterPaint.ts",
  "components/live/boardWriter.ts",
  "components/live/lightStories.ts",
  "components/live/schedule.ts",
  "components/live/prep/arrange.ts",
  "components/live/yours/arrange.ts",
  "lib/live/prep/place.ts",
  "lib/rosters/buildWatchlist.ts",
  "lib/watchlist.ts",
  "lib/game/teamCues.ts",
  // The game's counts for the recap (Jed, Dec 5): the board tells it about every open and close as it happens.
  "lib/recap/tally.ts",
  // Gray out when said (Jed, Jan 1): what was said is matched to the board, and the gray put on it.
  "lib/live/said/words.ts",
  "lib/live/said/mentions.ts",
  "lib/live/said/marks.ts",
  "lib/live/said/stats.ts",
  "lib/live/said/values.ts",
  "lib/live/said/names.ts",
  "lib/live/said/clues.ts",
  "lib/live/said/items.ts",
  "lib/live/said/listen.ts",
  "lib/live/said/grays.ts",
  "components/live/checkOff.ts",
];
/** Where the grays and the switch are kept: localStorage, so never from the path. */
const GRAY_STORES = ["lib/live/checkedStore.ts", "lib/live/graySwitch.ts"];
const ENGINE = readdirSync(join(ROOT, "lib/matching"))
  .filter((file) => /\.tsx?$/.test(file))
  .map((file) => `lib/matching/${file}`);
const LIVE_SCREEN = "components/live/LiveScreen.tsx";
/** The browser's match log: it keeps rows in localStorage, so only the live screen may call it, and only after paint. */
const MATCH_LOG = "lib/matching/matchLog.ts";
/** Where the game's counts are kept across a reload: localStorage, so never from the path. */
const CHECKPOINT = "lib/recap/checkpoint.ts";

const NEVER_ON_THE_PATH = /\bawait\b|\basync\b|\bfetch\(|localStorage|sessionStorage|indexedDB|\bapi\(|apiClient/;

const IMPORT_FORMS = [
  /\bfrom\s+(["'])([^"']+)\1/g,
  /(?:^|[;\s])import\s+(["'])([^"']+)\1/g,
  /\bimport\s*\(\s*(["'`])([^"'`]+)\1\s*\)/g,
  /\brequire\s*\(\s*(["'`])([^"'`]+)\1\s*\)/g,
];

function specifiersIn(text: string, valuesOnly = false): string[] {
  const scanned = valuesOnly
    ? text
        .replace(/\bimport\s+type\s+[^;]+;/g, "")
        .replace(/\bimport\s*\{([^}]*)\}\s*from\s*(["'])[^"']+\2/g, (whole, names: string) =>
          names.split(",").every((name) => /^\s*type\s/.test(name) || name.trim() === "") ? "" : whole,
        )
    : text;
  return [...new Set(IMPORT_FORMS.flatMap((form) => [...scanned.matchAll(form)].map((match) => match[2])))];
}

function resolveLocal(fromPath: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) base = specifier.slice(2);
  else if (specifier.startsWith(".")) base = normalize(join(dirname(fromPath), specifier));
  else return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    if (/\.tsx?$/.test(candidate) && existsSync(join(ROOT, candidate))) return candidate;
  }
  return base;
}

/** Every local file reachable from the roots, mapped to the file that first reached it. */
function reachable(roots: readonly string[], valuesOnly = false): Map<string, string> {
  const seen = new Map<string, string>(roots.map((path) => [path, "(root)"]));
  const queue = [...roots];
  while (queue.length > 0) {
    const path = queue.shift()!;
    if (!existsSync(join(ROOT, path))) continue;
    // A server action's module stays on the server: a client gets only a reference to call.
    if (valuesOnly && /^\s*["']use server["']/m.test(source(path))) continue;
    for (const specifier of specifiersIn(source(path), valuesOnly)) {
      const target = resolveLocal(path, specifier);
      if (target === null || seen.has(target)) continue;
      seen.set(target, path);
      queue.push(target);
    }
  }
  return seen;
}

describe("the import walker", () => {
  it("sees every way a file can name a module", () => {
    const text = [
      `import { a } from "@/lib/one";`,
      `import type { B } from '@/lib/two';`,
      `import "@/lib/three";`,
      `const four = await import("@/lib/four");`,
      "const five = require(`../five`);",
    ].join("\n");
    expect(specifiersIn(text).sort()).toEqual(["@/lib/one", "@/lib/two", "@/lib/three", "@/lib/four", "../five"].sort());
  });

  it("leaves type-only imports out of a bundle", () => {
    expect(specifiersIn(`import type { A } from "@/a";\nimport { type B } from "@/b";\nimport { C } from "@/c";`, true)).toEqual(["@/c"]);
  });
});

describe("the voice path", () => {
  it("every file on it exists", () => {
    for (const path of [...VOICE_PATH, LIVE_SCREEN]) expect(existsSync(join(ROOT, path)), path).toBe(true);
    expect(ENGINE).toContain("lib/matching/SpotterEngine.ts");
  });

  for (const path of [...VOICE_PATH, ...ENGINE.filter((file) => file !== MATCH_LOG)]) {
    it(`${path} never waits, fetches or stores`, () => {
      expect(withoutComments(source(path))).not.toMatch(NEVER_ON_THE_PATH);
    });
  }

  it("reaches nothing on the server, no storage, and the match log only by type, through anything it imports", () => {
    const leaks = [...reachable([...VOICE_PATH, ...ENGINE.filter((file) => file !== MATCH_LOG)], true)]
      .filter(([path]) => path.startsWith("lib/server/") || path === MATCH_LOG || path === CHECKPOINT || GRAY_STORES.includes(path) || path.startsWith("app/"))
      .map(([path, importer]) => `${importer} -> ${path}`);
    expect(leaks).toEqual([]);
  });

  it("the walk reaches past the roots", () => {
    expect(reachable(VOICE_PATH).has("lib/matching/SpotterEngine.ts")).toBe(true);
  });
});

describe("gray out when said stays on the live board", () => {
  // Printouts never show gray, and the onboarding practice step doesn't have it (Jed, Jan 1).
  it.each(["components/print/PrintScreen.tsx", "components/print/Sheet.tsx", "components/onboarding/Practice.tsx"])(
    "%s never reaches the gray list",
    (root) => {
      const gray = ["components/live/checkOff.ts", "lib/live/said/grays.ts", "lib/live/said/listen.ts", ...GRAY_STORES];
      expect([...reachable([root], true).keys()].filter((path) => gray.includes(path))).toEqual([]);
    },
  );
});

/** The text of a `const name = (...) => { ... }` in the live screen, up to the next const at the same depth. */
function liveFunction(name: string): string {
  const text = source(LIVE_SCREEN);
  const start = text.indexOf(`  const ${name} = `);
  expect(start, `${name} not found in ${LIVE_SCREEN}`).toBeGreaterThan(-1);
  const end = text.indexOf("\n  const ", start + 1);
  return withoutComments(text.slice(start, end === -1 ? undefined : end));
}

describe("the live screen's result handler", () => {
  const body = liveFunction("onResults");
  const paint = body.indexOf("afterPaint(");
  const beforePaint = body.slice(0, paint);

  it("is what the Deepgram stream calls", () => {
    expect(source(LIVE_SCREEN)).toMatch(/useDeepgramStream\(\{[\s\S]*?onResults: \(results, _receivedAt, connectionId\) => onResults\(results, connectionId\)/);
  });

  it("never waits, fetches or stores", () => {
    expect(body).not.toMatch(NEVER_ON_THE_PATH);
  });

  it("runs the matcher and opens the tiles before it waits for paint", () => {
    expect(paint).toBeGreaterThan(-1);
    // hear() is the matcher plus its game-word take-backs (lib/live/voice.ts, walked with the rest of the path).
    expect(beforePaint).toMatch(/hear\(voice, results, connectionId\)/);
    expect(beforePaint).toMatch(/apply\(outcome, words, stretchOf\(results, connectionId\)\)/);
  });

  it("writes the log and the heard words only after paint, and sets no React state", () => {
    expect(beforePaint).not.toMatch(/logRows\(|appendLogRows\(|writeHeard\(|set[A-Z]\w*\(/);
    expect(body.indexOf("logRows(")).toBeGreaterThan(paint);
    expect(body.indexOf("writeHeard(")).toBeGreaterThan(paint);
  });

  it("apply, the board writes, never waits, fetches, stores or renders", () => {
    const apply = liveFunction("apply");
    expect(apply).not.toMatch(NEVER_ON_THE_PATH);
    expect(apply).not.toMatch(/set[A-Z]\w*\(|logRows\(|appendLogRows\(/);
    expect(apply).toMatch(/step\(voice, /);
    expect(apply).toMatch(/board\.openPlayer\(/);
  });

  it("the match log is called from one place, and that place is only ever run after paint", () => {
    const text = withoutComments(source(LIVE_SCREEN));
    expect([...text.matchAll(/appendLogRows\(/g)].length).toBe(1);
    expect(liveFunction("logRows")).toMatch(/appendLogRows\(/);
    // Every other call of logRows is an afterPaint callback's whole body; onResults' own is checked above.
    const calls = [...text.matchAll(/logRows\(/g)].length;
    const inPaint = [...text.matchAll(/afterPaint\(\(\) => logRows\(/g)].length;
    expect(calls).toBe(inPaint + 1);
  });

  it("counts for the recap without storing: opens and closes in memory, names with the log after paint, saves from a timer", () => {
    const text = withoutComments(source(LIVE_SCREEN));
    expect(existsSync(join(ROOT, CHECKPOINT))).toBe(true);
    // The writer's onOpen is on the path: one call into the in-memory tally and nothing else.
    expect(text).toMatch(/onOpen:\s*\(id, how\)\s*=>\s*tally\.current\.opened\(id, how, performance\.now\(\)\),/);
    // Names said and held back are counted where the log is written, which only ever runs after paint.
    expect(liveFunction("logRows")).toMatch(/tally\.current\.heard\(/);
    expect([...text.matchAll(/tally\.current\.heard\(/g)].length).toBe(1);
    // The checkpoint is written in one place: the timer's save, never the result handler or the board writes.
    expect([...text.matchAll(/writeCheckpoint\(/g)].length).toBe(1);
    expect(liveFunction("save")).toMatch(/writeCheckpoint\(/);
    for (const name of ["onResults", "apply", "logRows", "takeDown"]) expect(liveFunction(name), name).not.toMatch(/Checkpoint\(/);
  });

  it("shares this laptop's opens with the booth without sending on the path: queued in memory, sent after paint (Jed, Dec 6)", () => {
    const text = withoutComments(source(LIVE_SCREEN));
    // The writer's onShare only hands the open to a ref.
    expect(text).toMatch(/onShare:\s*\(id, how\)\s*=>\s*shareOpen\.current\(id, how\),/);
    // What that ref does: push to a list, and ask for the send after paint. No await, fetch or storage.
    const start = text.indexOf("shareOpen.current = (id, how) => {");
    expect(start).toBeGreaterThan(-1);
    const share = text.slice(start, text.indexOf("\n    };", start));
    expect(share).not.toMatch(NEVER_ON_THE_PATH);
    expect(share).not.toMatch(/\.send\(|set[A-Z]\w*\(/);
    expect(share).toMatch(/outgoing\.current\.push\(id\)/);
    expect(share).toMatch(/afterPaint\(\(\) => sendOpens\(\)\)/);
    // The one place this laptop's opens leave it.
    expect([...text.matchAll(/\.send\(/g)].length).toBe(1);
    expect(liveFunction("sendOpens")).toMatch(/link\.current\?\.send\(ids\)/);
  });

  it("grays what was said only after paint, from a final result, with nothing to wait for; the words go nowhere (Jed, Jan 1)", () => {
    const text = withoutComments(source(LIVE_SCREEN));
    for (const file of readdirSync(join(ROOT, "lib/live/said"))) expect(VOICE_PATH, file).toContain(`lib/live/said/${file}`);
    expect(beforePaint).not.toMatch(/graySaid\(|listener|toHear|grays\./);
    expect(body.indexOf("graySaid(")).toBeGreaterThan(body.indexOf("logRows("));
    expect([...text.matchAll(/graySaid\(/g)].length).toBe(1);
    const graySaid = liveFunction("graySaid");
    expect(graySaid).toMatch(/^\s*const graySaid[^\n]*\n\s*if \(!results\.is_final/);
    expect(graySaid).not.toMatch(NEVER_ON_THE_PATH);
    expect(graySaid).not.toMatch(/set[A-Z]\w*\(|buildListening\(|itemsOf\(/);
    // Only the short ids leave it.
    expect(graySaid).toMatch(/\.map\(shortId\);/);
    for (const [, sent] of text.matchAll(/link\.current\?\.said\(([^,)]+)/g)) expect(["ids", "grays.current.toSend("]).toContain(sent);
    // The list is kept in one place.
    expect([...text.matchAll(/writeGrays\(/g)].length).toBe(1);
    expect(liveFunction("keepGrays")).toMatch(/writeGrays\(/);
  });

  it("the booth's link is never reachable from the voice path", () => {
    const BOOTH = ["lib/booth/client.ts", "lib/booth/wire.ts"];
    for (const path of BOOTH) expect(existsSync(join(ROOT, path)), path).toBe(true);
    const reached = reachable([...VOICE_PATH, ...ENGINE.filter((file) => file !== MATCH_LOG)]);
    expect(BOOTH.filter((path) => reached.has(path))).toEqual([]);
  });

  it("analytics is never reachable from the voice path, and the live screen sends none (Dec 6: tiles are counted at End game)", () => {
    const ANALYTICS = ["lib/analytics/track.ts", "lib/analytics/events.ts"];
    for (const path of ANALYTICS) expect(existsSync(join(ROOT, path)), path).toBe(true);
    const reached = reachable([...VOICE_PATH, ...ENGINE.filter((file) => file !== MATCH_LOG)]);
    expect(ANALYTICS.filter((path) => reached.has(path))).toEqual([]);
    expect(withoutComments(source(LIVE_SCREEN))).not.toMatch(/\btrack\(|lib\/analytics/);
  });

  it("afterPaint is the real one, from lib/afterPaint", () => {
    expect(specifiersIn(source(LIVE_SCREEN))).toContain("@/lib/afterPaint");
  });
});

describe("the board writer, the DOM writes on the path", () => {
  const WRITER = "components/live/boardWriter.ts";
  const LAYOUT_READ =
    /getBoundingClientRect|getClientRects|offset(Width|Height|Top|Left)|client(Width|Height|Top|Left)|scroll(Width|Height|Top|Left)|getComputedStyle|innerText|measureText/;
  const MAKES_ELEMENTS = /createElement|cloneNode|innerHTML|outerHTML|insertAdjacent|appendChild|append\(|prepend\(|replaceChildren|insertBefore/;

  it("reads no layout, creates no element, and imports no React: opening a tile can't ask for a render", () => {
    // The writer, and the storylines it lights on the storyline boards (Phase 5).
    for (const file of [WRITER, "components/live/lightStories.ts"]) {
      const text = withoutComments(source(file));
      expect(text, file).not.toMatch(LAYOUT_READ);
      expect(text, file).not.toMatch(MAKES_ELEMENTS);
      expect(
        specifiersIn(text).filter((specifier) => /^react/.test(specifier)),
        file,
      ).toEqual([]);
    }
  });

  it("the live screen lights storylines through the writer, from lightStories", () => {
    const text = withoutComments(source(LIVE_SCREEN));
    expect(text).toMatch(/onOpenChange:\s*\(open\)\s*=>\s*lightStories\(/);
  });

  it("nothing on the live board animates", () => {
    for (const file of readdirSync(join(ROOT, "components/live/layouts"))) {
      expect(source(`components/live/layouts/${file}`), file).not.toMatch(/\btransition-(?!none)|\banimate-|@keyframes/);
    }
  });
});

// =============================================================================
// No server key reaches the browser (from the parked test/isolation.test.ts):
// no client bundle file reads a server-only environment variable, the
// Deepgram and OpenRouter keys among them. The browser gets a short-lived Deepgram
// token from /api/deepgram/token, never the key.
// =============================================================================

function files(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(join(ROOT, path)).isDirectory()) return files(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("the keys stay on the server", () => {
  const clientRoots = [...files("app"), ...files("components")].filter((path) => /^\s*["']use client["']/m.test(source(path)));

  it("finds the client modules, the live screen among them", () => {
    expect(clientRoots).toContain(LIVE_SCREEN);
  });

  it("no file in a client bundle reads a server-only environment variable", () => {
    const offenders: string[] = [];
    for (const [path, importer] of reachable(clientRoots, true)) {
      if (!existsSync(join(ROOT, path)) || !/\.(ts|tsx)$/.test(path)) continue;
      const text = source(path);
      const envs = [...text.matchAll(/process\.env\.([A-Z0-9_]+)/g)]
        .map((match) => match[1])
        .filter((name) => !name.startsWith("NEXT_PUBLIC_") && name !== "NODE_ENV");
      if (envs.length > 0) offenders.push(`${importer} -> ${path} reads ${envs.join(", ")}`);
    }
    expect(offenders).toEqual([]);
  });
});
