import { AiError, chat, textPart, UPLOAD_MODEL, type ContentPart, type OpenRouterClient, type OpenRouterUsage } from "@/lib/ai/openrouter";
import { detectFile, type Detected } from "./detect";
import { readExtras, type Extras } from "./extras";
import { normalizeAnswer, type FileAnswer } from "./normalize";
import { whyPdfRefused } from "./pdf";
import { prepare, PrepareError } from "./prepare";
import { findProblems, type ReadFile } from "./problems";
import { UPLOAD_SYSTEM_PROMPT, userIntro } from "./prompt";
import { UPLOAD_SCHEMA, UPLOAD_SCHEMA_NAME } from "./schema";
import { MAX_FILE_BYTES } from "@/lib/uploadLimits";
import { type FileCode, type FileResult, type SourceType, type UploadResult } from "./types";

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

/**
 * A file over this size has its notes read one at a time with the other big
 * ones: each read in flight holds its own copies of the file.
 */
const BIG_FILE_BYTES = 5 * 1024 * 1024;

/** How much longer a file waits for its notes once its roster is read. */
const NOTES_GRACE_MS = 25_000;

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

  let bigTurn: Promise<unknown> = Promise.resolve();
  const inTurn: InTurn = (read) => {
    const mine = bigTurn.then(read);
    bigTurn = mine;
    return mine;
  };
  const deadline = Date.now() + (options.timeoutMs ?? READ_TIMEOUT_MS);
  // A few at a time, largest first: each file in flight holds several copies
  // of itself (base64, the request), and the biggest take longest to read.
  const order = items.map((_, index) => index).sort((a, b) => items[b].bytes.byteLength - items[a].bytes.byteLength);
  const answers: Outcome[] = new Array(items.length);
  const worker = async () => {
    for (let index = order.shift(); index !== undefined; index = order.shift()) {
      answers[index] = await readOne(items[index], index, options.client, deadline, addUsage, inTurn);
    }
  };
  await Promise.all(Array.from({ length: Math.min(READ_AT_ONCE, items.length) }, worker));

  const read: ReadFile[] = [];
  const files: FileResult[] = answers.map((outcome, index) => {
    if (!outcome.ok) return { index, ...outcome };
    read.push({ index, answer: outcome.answer });

    return { index, ok: true, source: outcome.source, ...outcome.answer };
  });

  return { result: { files, problems: findProblems(read) }, totals };
}

type Unread = Omit<Extract<FileResult, { ok: false }>, "index">;
type Outcome = { ok: true; source: SourceType; answer: FileAnswer } | Unread;

/** Runs one big file's notes after the last one's. */
type InTurn = (read: () => Promise<Extras | null>) => Promise<Extras | null>;

async function readOne(
  item: UploadItem,
  index: number,
  client: OpenRouterClient,
  deadline: number,
  addUsage: (usage: OpenRouterUsage) => void,
  inTurn: InTurn,
): Promise<Outcome> {
  if (item.tooLarge || item.bytes.byteLength > MAX_FILE_BYTES) return { ok: false, source: null, code: "file_too_large" };
  if (item.bytes.byteLength === 0) return { ok: false, source: null, code: "empty_file" };
  const found: Detected = item.pasted ? { type: "text" } : detectFile(item.bytes);
  if (found.type === null) return { ok: false, source: null, code: found.code, ...(found.format ? { format: found.format } : {}) };
  const source = found.type;

  const big = item.bytes.byteLength > BIG_FILE_BYTES;
  // Said only if the service turns the PDF down; the bytes are gone by then.
  const refusedAs = source === "pdf" ? whyPdfRefused(item.bytes) : null;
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

  // The notes and team boxes, beside the main read: a file that doesn't read lets go of them.
  const stop = new AbortController();
  const signal = AbortSignal.any([stop.signal, AbortSignal.timeout(left)]);
  const notes = () => (signal.aborted ? Promise.resolve(null) : readExtras(client, userIntro(source), parts, signal, addUsage));
  const extras = big ? inTurn(notes) : notes();
  const notRead = (code: FileCode, looksLike: string | null = null) => {
    stop.abort();
    return fail(index, source, code, looksLike);
  };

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
    if (outcome.kind === "length") return notRead("cut_off");
    if (outcome.kind === "empty") return notRead("bad_answer");
    let parsed: unknown;
    try {
      parsed = JSON.parse(outcome.text);
    } catch {
      return notRead("bad_answer");
    }
    const answer = normalizeAnswer(parsed);
    if (!answer) return notRead("bad_answer");
    if (answer.kinds.length === 0 && answer.players.length === 0 && answer.stats.length === 0 && answer.schedule.length === 0) {
      return notRead("nothing_found", answer.looksLike);
    }
    const grace = setTimeout(() => stop.abort(), NOTES_GRACE_MS);
    const more = await extras;
    clearTimeout(grace);
    if (more) Object.assign(answer, more);
    else {
      answer.missedNotes = true;
      console.info(`[StatCast] Upload file ${index + 1} (${source}): notes not read.`);
    }
    return { ok: true, source, answer };
  } catch (error) {
    const code = error instanceof AiError ? error.code : "ai_failed";
    // Trying a PDF it can't open again won't help, so the person hears what's wrong with it.
    return notRead(code === "ai_bad_request" && refusedAs ? refusedAs : code);
  }
}

/** A file that didn't read. The log line is its place, its type and the code: never its name or anything in it (TECH_RULES 4). */
function fail(index: number, source: SourceType, code: FileCode, looksLike: string | null = null): Unread {
  console.info(`[StatCast] Upload file ${index + 1} (${source}) not read: ${code}.`);
  return { ok: false, source, code, ...(looksLike ? { looksLike } : {}) };
}
