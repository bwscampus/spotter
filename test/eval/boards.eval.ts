import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { expect, it } from "vitest";
import { createOpenRouterClient } from "@/lib/ai/openrouter";
import { readBoard } from "@/lib/upload/boardRead";
import { compose } from "@/lib/yourBoard/compose";

// =============================================================================
// Reads a folder of real boards the way "Upload your own board" does, as many
// times as asked, and saves each layout beside them (kept off the repo: the
// boards show real players). The console gets codes, seconds and cost only
// (TECH_RULES 4). It spends OpenRouter money.
//
//   npm run eval:boards -- <folder> <where to save the layouts> [times]
// =============================================================================

const [folder, out] = [process.env.BOARDS_DIR, process.env.BOARDS_OUT];
const times = Number(process.env.BOARDS_TIMES) || 1;
const AT_ONCE = 4;

it.runIf(folder && out)("reads the boards", async () => {
  const key = process.env.OPENROUTER_API_KEY;
  expect(key, "OPENROUTER_API_KEY is not set").toBeTruthy();
  const client = createOpenRouterClient(key!);
  const dir = resolve(folder!);
  mkdirSync(resolve(out!), { recursive: true });
  const jobs = readdirSync(dir)
    .filter((file) => !file.startsWith("."))
    .sort()
    .flatMap((file) => Array.from({ length: times }, (_, i) => ({ file, run: i + 1 })));
  let cost = 0;
  const rows: string[] = [];
  const work = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { file, run } = job;
      const started = Date.now();
      const { result, totals } = await readBoard({ bytes: new Uint8Array(readFileSync(join(dir, file))) }, { client });
      cost += totals.costUsd;
      const kind = extname(file).slice(1);
      const name = `${basename(file, extname(file))}.${kind}${times > 1 ? `.${run}` : ""}.json`;
      writeFileSync(
        join(resolve(out!), name),
        JSON.stringify(
          { ...result, ...(result.ok ? { layout: compose(result.facts) } : {}), seconds: Math.round((Date.now() - started) / 1000), costUsd: totals.costUsd },
          null,
          2,
        ),
      );
      rows.push(
        `${name.padEnd(60)} ${(result.ok ? "ok" : result.code).padEnd(18)} ${String(Math.round((Date.now() - started) / 1000)).padStart(3)}s  $${totals.costUsd.toFixed(4)}`,
      );
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  process.stdout.write(`${rows.sort().join("\n")}\ntotal $${cost.toFixed(4)}\n`);
});
