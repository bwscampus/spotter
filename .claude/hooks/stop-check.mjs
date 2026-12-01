#!/usr/bin/env node
// Stop hook (.claude/settings.json): runs npm run check (route types, TypeScript
// and ESLint) before Claude stops, and exits 2 with the errors so it fixes them.
// Full tests stay in CLAUDE.md's routine and CI. When this hook already sent Claude back once
// (stop_hook_active), it lets the stop through, so a failure Claude cannot
// fix, or a stop to ask Jed something, never loops.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8") || "{}");
} catch {
  // No input: run the checks anyway.
}
if (input.stop_hook_active === true) process.exit(0);

const cwd = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
for (const script of ["check"]) {
  const run = spawnSync("npm", ["run", script], { cwd, encoding: "utf8" });
  if (run.status !== 0) {
    process.stderr.write(`${run.stdout ?? ""}${run.stderr ?? ""}\nnpm run ${script} failed. Fix it before stopping.\n`);
    process.exit(2);
  }
}
process.exit(0);
