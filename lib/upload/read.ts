import { AiError, chat, textPart, UPLOAD_MODEL, type ContentPart, type OpenRouterClient, type OpenRouterUsage } from "@/lib/ai/openrouter";
import { detectType } from "./detect";
import { normalizeAnswer, type FileAnswer } from "./normalize";
import { prepare, PrepareError } from "./prepare";
import { findProblems, type ReadFile } from "./problems";
import { UPLOAD_SYSTEM_PROMPT, userIntro } from "./prompt";
import { UPLOAD_SCHEMA, UPLOAD_SCHEMA_NAME } from "./schema";
import { MAX_FILE_BYTES, type FileCode, type FileResult, type SourceType, type UploadResult } from "./types";

// =============================================================================
// Reads an upload: each file on its own model call, all at once, so one slow
// or bad file never holds up or fails the rest, and each call stays inside
// Cloudflare's ~100 s (DECISIONS, Dec 1). Then the checks run across them all.
// Everything stays in memory; nothing is logged but codes and counts.
// =============================================================================

/**
 * The time for the whole read, from the first file's preparation to the last
 * model answer. Cloudflare cuts a request at about 100 s; converting photos
 * counts too, so each call gets only what's left of this.
 */
export const READ_TIMEOUT_MS = 85_000;

/**
 * Files prepared and read at the same time. Each holds several copies of
 * itself while in flight; three 20 MB files fit the server's 500 MB, and ten
 * files still finish inside the budget (the eight real ones took 18 s each at most).
 */
export const READ_AT_ONCE = 3;

/** A call with less time left than this isn't started: it would only be cut off. */
const MIN_CALL_MS = 5_000;

/** Output tokens per file, thinking included. A long stats PDF needs most of it. */
export const MAX_OUTPUT_TOKENS = 32_000;

/** One file or the pasted text, as bytes. readUpload takes them over: each item's bytes are let go once it's prepared. */
export type UploadItem = { bytes: Uint8Array; pasted?: boolean; /** Over 20 MB: dropped while it arrived (multipart.ts). */ tooLarge?: boolean };

export interface ReadTotals {
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  costUsd: number;
}

export interface ReadOptions {
  client: OpenRouterClient;
  /** For the whole read (READ_TIMEOUT_MS); a test makes it short. */
  timeoutMs?: number;
}

export async function readUpload(items: readonly UploadItem[], options: ReadOptions): Promise<{ result: UploadResult; totals: ReadTotals }> {
  const totals: ReadTotals = { inputTokens: 0, outputTokens: 0, cachedTokens: 0, costUsd: 0 };
  const addUsage = (usage: OpenRouterUsage) => {
    totals.inputTokens += usage.prompt_tokens ?? 0;
    totals.outputTokens += usage.completion_tokens ?? 0;
    totals.cachedTokens += usage.prompt_tokens_details?.cached_tokens ?? 0;
    totals.costUsd += usage.cost ?? 0;
  };

  const deadline = Date.now() + (options.timeoutMs ?? READ_TIMEOUT_MS);
  // A few at a time, largest first: each file in flight holds several copies
  // of itself (base64, the request), and the biggest take longest to read.
  const order = items.map((_, index) => index).sort((a, b) => items[b].bytes.byteLength - items[a].bytes.byteLength);
  const answers: Outcome[] = new Array(items.length);
  const worker = async () => {
    for (let index = order.shift(); index !== undefined; index = order.shift()) {
      answers[index] = await readOne(items[index], index, options.client, deadline, addUsage);
    }
  };
  await Promise.all(Array.from({ length: Math.min(READ_AT_ONCE, items.length) }, worker));

  const read: ReadFile[] = [];
  const files: FileResult[] = answers.map((outcome, index) => {
    if (!outcome.ok) return { index, ok: false, source: outcome.source, code: outcome.code };
    read.push({ index, answer: outcome.answer });
    const { kinds, team, players, stats, schedule } = outcome.answer;
    return { index, ok: true, source: outcome.source, kinds, team, players, stats, schedule };
  });

  return { result: { files, problems: findProblems(read) }, totals };
}

type Outcome = { ok: true; source: SourceType; answer: FileAnswer } | { ok: false; source: SourceType | null; code: FileCode };

async function readOne(
  item: UploadItem,
  index: number,
  client: OpenRouterClient,
  deadline: number,
  addUsage: (usage: OpenRouterUsage) => void,
): Promise<Outcome> {
  if (item.tooLarge || item.bytes.byteLength > MAX_FILE_BYTES) return { ok: false, source: null, code: "file_too_large" };
  if (item.bytes.byteLength === 0) return { ok: false, source: null, code: "empty_file" };
  const source: SourceType | null = item.pasted ? "text" : detectType(item.bytes);
  if (source === null) return { ok: false, source: null, code: "unsupported_type" };

  let parts: ContentPart[];
  try {
    parts = await prepare(item.bytes, source);
  } catch (error) {
    return fail(index, source, error instanceof PrepareError ? error.code : "unreadable_file");
  } finally {
    // The prepared copy is all the call needs: the original can go.
    item.bytes = new Uint8Array(0);
  }
  if (parts.every((part) => part.type === "text" && part.text.trim() === "")) return { ok: false, source, code: "empty_file" };

  const left = deadline - Date.now();
  if (left < MIN_CALL_MS) return fail(index, source, "ai_timeout");

  try {
    const outcome = await chat(
      client,
      {
        model: UPLOAD_MODEL,
        system: UPLOAD_SYSTEM_PROMPT,
        content: [textPart(userIntro(source)), ...parts],
        schema: UPLOAD_SCHEMA,
        schemaName: UPLOAD_SCHEMA_NAME,
        maxTokens: MAX_OUTPUT_TOKENS,
        // Not "low": it read a two-page spotting board four times and stopped after 4 to 14 of its 54 players. A plain roster takes no longer.
        reasoning: "medium",
      },
      AbortSignal.timeout(left),
      addUsage,
    );
    if (outcome.kind === "length") return fail(index, source, "cut_off");
    if (outcome.kind === "empty") return fail(index, source, "bad_answer");
    let parsed: unknown;
    try {
      parsed = JSON.parse(outcome.text);
    } catch {
      return fail(index, source, "bad_answer");
    }
    const answer = normalizeAnswer(parsed);
    if (!answer) return fail(index, source, "bad_answer");
    if (answer.kinds.length === 0 && answer.players.length === 0 && answer.stats.length === 0 && answer.schedule.length === 0) {
      return fail(index, source, "nothing_found");
    }
    return { ok: true, source, answer };
  } catch (error) {
    return fail(index, source, error instanceof AiError ? error.code : "ai_failed");
  }
}

/** A file that didn't read. The log line is its place, its type and the code: never its name or anything in it (TECH_RULES 4). */
function fail(index: number, source: SourceType, code: FileCode): Outcome {
  console.info(`[StatCast] Upload file ${index + 1} (${source}) not read: ${code}.`);
  return { ok: false, source, code };
}
