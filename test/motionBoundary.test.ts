import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// docs/TECH_RULES.md rule 2: the live board has no animation. Motion (the
// library and lib/motion/presets) and liquid glass are for ordinary screens.
// Any file on the board's path, today or once the rebuild adds it, must not
// import them. A path is on the board's path if a folder in it is named
// "board" or "live", or it is the engine.

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SCAN = ["app", "components", "lib"];
const ON_BOARD_PATH = /(^|\/)(board|live)(\/|$)|^lib\/(matching|deepgram|audio)\//;
const FORBIDDEN = /from\s+["'](motion(\/[^"']*)?|framer-motion|liquid-glass-react|@\/lib\/motion\/[^"']*|@\/components\/ds\/(MotionRoot|Glass))["']/;

function walk(dir: string): string[] {
  if (!existsSync(join(ROOT, dir))) return [];
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = join(dir, name);
    return statSync(join(ROOT, path)).isDirectory() ? walk(path) : /\.(tsx?|mjs|js)$/.test(name) ? [path] : [];
  });
}

describe("the live board never animates", () => {
  const boardFiles = SCAN.flatMap(walk).filter((file) => ON_BOARD_PATH.test(relative(ROOT, join(ROOT, file))));

  it("finds the engine, so the scan is looking in the right place", () => {
    expect(boardFiles.some((f) => f.startsWith("lib/matching/"))).toBe(true);
  });

  it.each(boardFiles)("%s imports no Motion and no liquid glass", (file) => {
    expect(readFileSync(join(ROOT, file), "utf8")).not.toMatch(FORBIDDEN);
  });

  it("globals.css switches off every transition and animation inside [data-live-board]", () => {
    const css = readFileSync(join(ROOT, "app/globals.css"), "utf8");
    expect(css).toMatch(/\[data-live-board\],\s*\[data-live-board\] \*\s*\{[^}]*animation:\s*none !important;[^}]*transition:\s*none !important;/);
  });
});
