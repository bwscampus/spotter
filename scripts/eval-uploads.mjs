// `npm run eval:uploads -- <folder>`: runs test/eval/uploads.eval.ts on a
// folder of upload files, for real (it spends OpenRouter money). The key comes
// from the environment, which the npm script fills from .env.local without
// anyone reading the file.
import { spawnSync } from "node:child_process";

const folder = process.argv[2];
if (!folder) {
  console.error("Usage: npm run eval:uploads -- <folder>");
  process.exit(1);
}
const run = spawnSync("npx", ["vitest", "run", "--config", "vitest.eval.config.mts"], {
  stdio: "inherit",
  env: { ...process.env, UPLOAD_EVAL_DIR: folder },
});
process.exit(run.status ?? 1);
