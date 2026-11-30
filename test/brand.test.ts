import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_NAME } from "@/lib/brand";
import { SITE_NAME, TAGLINE } from "@/lib/ui/site";

// docs/SPEC.md: the product name is not final, so the code names it once,
// APP_NAME in lib/brand.ts, and renaming is a one-line change. This holds every
// other file to it. Comments may say the name; code may not.

/** Files allowed to spell the name: the constant, a static file Next reads as text, and lib/audio (G1, never edited). */
const ALLOWED = new Set(["lib/brand.ts", "app/opengraph-image.alt.txt", "lib/audio/useMicrophone.ts"]);

const ROOT = new URL("../", import.meta.url);

describe("the product's name", () => {
  it("is StatCast until the name is final, and the site's name follows it", () => {
    expect(APP_NAME).toBe("StatCast");
    expect(SITE_NAME).toBe(APP_NAME);
    expect(TAGLINE.startsWith(APP_NAME)).toBe(true);
  });

  it("is spelled out in no app, component or lib code but lib/brand.ts", () => {
    const files = execFileSync("git", ["ls-files", "app", "components", "lib"], { cwd: ROOT, encoding: "utf8" })
      .split("\n")
      .filter((path) => /\.(ts|tsx)$/.test(path) && !ALLOWED.has(path));
    const offenders = files.flatMap((path) =>
      readFileSync(new URL(path, ROOT), "utf8")
        .split("\n")
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => /StatCast|STATCAST/.test(line) && !/^\s*(\/\/|\*|\/\*)/.test(line))
        .map(({ index }) => `${path}:${index + 1}`),
    );
    expect(offenders).toEqual([]);
  });
});
