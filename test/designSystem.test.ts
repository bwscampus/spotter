import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { colorTokens, contrast, edgePairs, onAzure, textPairs, tokenValue, type Mode } from "@/lib/design/tokens";

// The design system's promises (docs/TECH_RULES.md, SPEC general rules), held in code:
// - lib/design/tokens.ts matches app/globals.css, in both modes;
// - every text colour reaches 4.5:1 on the page and on a surface, in both modes;
// - no text size under 18px exists, and no source file asks for one.

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const css = readFileSync(join(ROOT, "app/globals.css"), "utf8");

function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start, `${selector} block in globals.css`).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf("}", start));
}

function cssValue(mode: Mode, name: string): string | undefined {
  const match = block(mode === "light" ? ":root" : '[data-mode="night"]').match(new RegExp(`--sc-${name}:\\s*(#[0-9a-fA-F]{6})`));
  return match?.[1].toLowerCase();
}

describe("colour tokens", () => {
  it.each(colorTokens.flatMap((t) => (["light", "night"] as const).map((mode) => [t.name, mode] as const)))("%s in %s matches globals.css", (name, mode) => {
    expect(cssValue(mode, name)).toBe(tokenValue(name, mode));
  });

  it.each(textPairs.flatMap(([text, bg]) => (["light", "night"] as const).map((mode) => [text, bg, mode] as const)))(
    "%s on %s in %s reaches 4.5:1",
    (text, bg, mode) => {
      expect(contrast(tokenValue(text, mode), tokenValue(bg, mode))).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(edgePairs.flatMap(([edge, bg]) => (["light", "night"] as const).map((mode) => [edge, bg, mode] as const)))(
    "control %s on %s in %s reaches 3:1",
    (edge, bg, mode) => {
      expect(contrast(tokenValue(edge, mode), tokenValue(bg, mode))).toBeGreaterThanOrEqual(3);
    },
  );

  it.each(["light", "night"] as const)("white text on deep azure reaches 4.5:1 in %s, pressed or not", (mode) => {
    expect(contrast(onAzure, tokenValue("azure", mode))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(onAzure, tokenValue("azure-hover", mode))).toBeGreaterThanOrEqual(4.5);
  });

  it("Night booth keeps dark text on a light page (no white-on-black)", () => {
    expect(contrast(tokenValue("page", "night"), "#000000")).toBeGreaterThan(contrast(tokenValue("page", "night"), "#ffffff"));
    expect(contrast(tokenValue("ink", "night"), "#000000")).toBeLessThan(contrast(tokenValue("ink", "night"), "#ffffff"));
  });
});

describe("type never goes under 18px", () => {
  it("removes Tailwind's own sizes and defines none under 18px", () => {
    expect(css).toMatch(/--text-\*:\s*initial;/);
    const sizes = [...css.matchAll(/--text-([a-z]+):\s*([\d.]+)rem;/g)].map(([, name, rem]) => [name, Number(rem) * 16] as const);
    expect(sizes.length).toBeGreaterThanOrEqual(6);
    for (const [name, px] of sizes) expect(px, `--text-${name}`).toBeGreaterThanOrEqual(18);
  });

  // All our code. A shadcn component added later is scanned too (shadcn's own sizes go under 18px).
  const SOURCES = ["app", "components", "lib"];
  const walk = (dir: string): string[] =>
    readdirSync(join(ROOT, dir)).flatMap((name) => {
      const path = join(dir, name);
      return statSync(join(ROOT, path)).isDirectory() ? walk(path) : /\.(tsx?|css)$/.test(name) ? [path] : [];
    });
  const files = SOURCES.flatMap((dir) => walk(dir));
  // Drawings, not text: the landing page's little pictures (a paper board, a
  // file upload, a tile being typed in) sit inside [data-picture] with
  // aria-hidden, and their writing is drawn to scale (DECISIONS, Dec 3).
  const PICTURES = new Set([join("components", "landing", "landing.css")]);
  // The prep board packs a whole roster on one screen, so its floor is 13px (Jed, Dec 21). So does an uploaded board, in either format.
  const PREP_BOARD = new Set([
    join("components", "live", "prep", "prep.css"),
    join("components", "live", "yours", "yours.css"),
    join("components", "live", "layouts", "TemplateBoard.tsx"),
    join("components", "live", "layouts", "SheetStories.tsx"),
    join("components", "live", "layouts", "SheetRows.tsx"),
    // Its column heads (Jed, Dec 30: whole words, not cut off).
    join("components", "live", "layouts", "NumberRows.tsx"),
  ]);

  it.each(files)("%s asks for no small text", (file) => {
    // Comments may name the removed sizes; only code counts.
    const source = readFileSync(join(ROOT, file), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    // Removed sizes would silently do nothing; a pixel size under 18 breaks the rule.
    expect(source).not.toMatch(/\btext-(xs|sm|base|lg|xl|[2-9]xl)\b/);
    if (PICTURES.has(file)) return;
    const pixels = [
      ...source.matchAll(/text-\[(\d+(?:\.\d+)?)px\]|font-size:\s*(\d+(?:\.\d+)?)px|fontSize:\s*(\d+(?:\.\d+)?)\b|font:[^;]*?(\d+(?:\.\d+)?)px/g),
    ].map((m) => Number(m[1] ?? m[2] ?? m[3] ?? m[4]));
    for (const px of pixels) expect(px, relative(ROOT, file)).toBeGreaterThanOrEqual(PREP_BOARD.has(file) ? 13 : 18);
  });
});
