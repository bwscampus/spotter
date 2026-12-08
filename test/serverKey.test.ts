import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// =============================================================================
// TECH_RULES 6: OPENROUTER_API_KEY stays on the server. No file a "use
// client" module reaches by a value import names OPENROUTER, reads a
// server-only environment variable, or is the OpenRouter wire itself. The key
// part of test/parked/isolation.test.ts, back on now that lib/ai/openrouter.ts
// is back (Phase 3). Server actions ("use server") are where the walk stops:
// a client module calls them, but their code stays on the server.
// =============================================================================

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const source = (path: string) => readFileSync(join(ROOT, path), "utf8");

const IMPORT_FORMS = [/\bfrom\s+(["'])([^"']+)\1/g, /(?:^|[;\s])import\s+(["'])([^"']+)\1/g, /\bimport\s*\(\s*(["'`])([^"'`]+)\1\s*\)/g];

/** Value imports only: type-only imports are erased from a bundle. */
function specifiers(text: string): string[] {
  const values = text
    .replace(/\bimport\s+type\s+[^;]+;/g, "")
    .replace(/\bimport\s*\{([^}]*)\}\s*from\s*(["'])[^"']+\2/g, (whole, names: string) =>
      names.split(",").every((name) => /^\s*type\s/.test(name) || name.trim() === "") ? "" : whole,
    );
  return [...new Set(IMPORT_FORMS.flatMap((form) => [...values.matchAll(form)].map((match) => match[2])))];
}

function resolveLocal(from: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) base = specifier.slice(2);
  else if (specifier.startsWith(".")) base = normalize(join(dirname(from), specifier));
  else return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    if (/\.tsx?$/.test(candidate) && existsSync(join(ROOT, candidate))) return candidate;
  }
  return null;
}

function reachable(roots: string[]): Map<string, string> {
  const seen = new Map<string, string>(roots.map((path) => [path, "(root)"]));
  const queue = [...roots];
  while (queue.length > 0) {
    const path = queue.shift()!;
    // A "use server" module is a server action: the bundle gets a reference to it, never its code.
    if (path !== "(root)" && /^\s*["']use server["']/m.test(source(path))) continue;
    for (const specifier of specifiers(source(path))) {
      const target = resolveLocal(path, specifier);
      if (target === null || seen.has(target)) continue;
      seen.set(target, path);
      queue.push(target);
    }
  }
  return seen;
}

function files(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(join(ROOT, path)).isDirectory()) return files(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe("the OpenRouter key stays on the server (TECH_RULES 6)", () => {
  const clientRoots = [...files("app"), ...files("components")].filter((path) => /^\s*["']use client["']/m.test(source(path)));
  const bundle = reachable(clientRoots);

  it("finds the client modules", () => {
    expect(clientRoots).toContain("components/onboarding/HowHeard.tsx");
    expect(clientRoots.length).toBeGreaterThan(5);
  });

  it("no client-bundle file names OPENROUTER or reads a server-only environment variable", () => {
    const offenders: string[] = [];
    for (const [path, importer] of bundle) {
      const text = source(path);
      if (/OPENROUTER/.test(text)) offenders.push(`${importer} -> ${path} names OPENROUTER`);
      const envs = [...text.matchAll(/process\.env\.([A-Z0-9_]+)/g)]
        .map((match) => match[1])
        .filter((name) => !name.startsWith("NEXT_PUBLIC_") && name !== "NODE_ENV");
      if (envs.length > 0) offenders.push(`${importer} -> ${path} reads ${envs.join(", ")}`);
    }
    expect(offenders).toEqual([]);
  });

  it("follows client imports into lib/ and stops at server actions", () => {
    expect(bundle.has("lib/onboarding.ts")).toBe(true);
    expect(bundle.has("lib/server/auth.ts")).toBe(false);
  });

  it("the OpenRouter wire and the upload reader are in no client bundle", () => {
    expect(bundle.has("lib/ai/openrouter.ts")).toBe(false);
    expect([...bundle.keys()].filter((path) => path.startsWith("lib/upload/"))).toEqual([]);
  });
});
