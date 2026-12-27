// `npm run eval:boards -- <folder> <out> [times]`: runs test/eval/boards.eval.ts
// on a folder of boards, for real (it spends OpenRouter money). The key comes
// from the environment, which the npm script fills from .env.local without
// anyone reading the file.
import { spawnSync } from "node:child_process";

const [folder, out, times = "1"] = process.argv.slice(2);
if (!folder || !out) {
  console.error("Usage: npm run eval:boards -- <folder> <where to save the layouts> [times]");
  process.exit(1);
}
const run = spawnSync("npx", ["vitest", "run", "--config", "vitest.eval.config.mts", "test/eval/boards.eval.ts"], {
  stdio: "inherit",
  env: { ...process.env, BOARDS_DIR: folder, BOARDS_OUT: out, BOARDS_TIMES: times },
});
process.exit(run.status ?? 1);
