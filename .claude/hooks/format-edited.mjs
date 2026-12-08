#!/usr/bin/env node
// PostToolUse hook for Edit|Write|MultiEdit (.claude/settings.json): runs Prettier on
// the file Claude just wrote. Prettier skips whatever .prettierignore names, which
// keeps it off the engine (G1), migrations, design files, docs and Markdown.
// Files outside this repo (memory, plans, scratch) are left alone. It never blocks:
// a file Prettier can't parse is reported to Claude and left as written.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8") || "{}");
} catch {
  process.exit(0);
}
const target = input?.tool_input?.file_path;
if (typeof target !== "string" || target.length === 0) process.exit(0);

const root = resolve(process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd());
const absolute = isAbsolute(target) ? resolve(target) : resolve(root, target);
const inRepo = relative(root, absolute);
if (inRepo.startsWith("..") || isAbsolute(inRepo) || inRepo.split(sep)[0] === "node_modules" || !existsSync(absolute)) process.exit(0);

const prettier = join(root, "node_modules", ".bin", "prettier");
if (!existsSync(prettier)) process.exit(0);

const run = spawnSync(prettier, ["--write", "--ignore-unknown", "--log-level", "warn", inRepo], { cwd: root, encoding: "utf8" });
if (run.status !== 0) {
  process.stderr.write(`Prettier could not format ${inRepo}; it is left as written.\n${run.stderr ?? ""}`);
}
process.exit(0);
