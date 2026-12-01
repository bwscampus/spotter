#!/usr/bin/env node
// PreToolUse hook for Edit|Write|MultiEdit (.claude/settings.json): refuses any edit under
// lib/matching/, lib/deepgram/ or lib/audio/. Those folders are V2's proven
// engine, ported byte for byte and held to test/fixtures/g1-v3.sha256 (G1), and
// docs/TECH_RULES.md keeps them: never change the matcher's scoring or
// thresholds without Jed (docs/TECH_RULES.md rule 9). Exit 2 blocks the tool call and shows the message to Claude.
import { readFileSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

const PROTECTED = ["lib/matching/", "lib/deepgram/", "lib/audio/"];

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8") || "{}");
} catch {
  process.exit(0);
}
const target = input?.tool_input?.file_path ?? input?.tool_input?.notebook_path;
if (typeof target !== "string" || target.length === 0) process.exit(0);

const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const absolute = isAbsolute(target) ? resolve(target) : resolve(root, target);
const inRepo = relative(resolve(root), absolute).split(sep).join("/");
const hit = PROTECTED.find((folder) => inRepo.startsWith(folder));
if (!hit) process.exit(0);

process.stderr.write(
  `Blocked: ${inRepo} is under ${hit}, which is kept exactly as ported (docs/TECH_RULES.md rule 9, G1). ` +
    "Import its functions instead of editing them; numbers have their own TUNING blocks outside matcher.ts. " +
    "If Jed has asked for a change here, he must make or approve it himself, with its own tests and a new line in test/fixtures/g1-v3.sha256.\n",
);
process.exit(2);
