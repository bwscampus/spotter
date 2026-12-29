import { createOpenRouterClient } from "@/lib/ai/openrouter";
import { requireVerifiedUser } from "@/lib/server/auth";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { beginUsage, finishUsage } from "@/lib/server/usage";
import { readUploadForm } from "@/lib/upload/multipart";
import { cleanRedo, readBoard, type BoardCode, type BoardRedo } from "@/lib/upload/boardRead";

// =============================================================================
// Upload your own board (SPEC; Jed, Dec 28): POST multipart with one `file`, a
// photo or PDF of an old board. Answers what it looks like (BoardFacts,
// lib/yourBoard/compose.ts) for the page to draw; nothing is saved until Save
// board. A redo sends the last answer and the announcer's changes as JSON in
// `text`, with the same file again, or none for a design of ours. The file is
// read in memory and dropped, its name never read (TECH_RULES 3). It spends
// money like the upload engine, so the same gates and the same spend guard
// (route "upload": DECISIONS, Dec 6). Logs carry codes only (TECH_RULES 4).
// =============================================================================

export const maxDuration = 95;

const MESSAGES: Record<BoardCode | "unreadable", string> = {
  file_too_large: "That file is too big. Upload one up to 20 MB.",
  empty_file: "That file is empty. Try another one.",
  unsupported_type: "Upload a photo or a PDF of your board.",
  unreadable_file: "That file couldn't be opened. Try a photo or a PDF.",
  file_too_long: "That file is too big to read. Try a photo of the board.",
  not_a_board: "That file didn't look like a board. Try a clearer photo of the whole page, or a PDF.",
  bad_answer: "That board couldn't be read. Try a clearer photo of the whole page.",
  ai_timeout: "Reading took too long. Try again, or try a smaller photo.",
  ai_failed: "Something went wrong reading that. Try again in a moment.",
  unreadable: "That upload didn't come through. Try again.",
};

function fail(status: number, code: BoardCode | "unreadable" | "not_set_up", error?: string): Response {
  return Response.json({ code, error: error ?? MESSAGES[code as BoardCode] }, { status, headers: NO_STORE });
}

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireVerifiedUser();
  if (!gate.ok) return gate.response;

  const form = await readUploadForm(request);
  if (form.kind === "too_large") return fail(413, "file_too_large");
  if (form.kind !== "ok" || form.files.length > 1) return fail(400, "unreadable");
  let redo: BoardRedo | undefined;
  if (form.text !== null) {
    const asked = cleanRedo(parse(form.text));
    if (!asked) return fail(400, "unreadable");
    redo = asked;
  }
  const file = form.files.at(0);
  if (!file && !redo) return fail(400, "unreadable");
  if (file?.tooLarge) return fail(413, "file_too_large");

  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    console.error("[StatCast] Board read refused: OPENROUTER_API_KEY is not set.");
    return fail(503, "not_set_up", "Uploads aren't available right now. Try again in a few minutes.");
  }

  const usage = await beginUsage(gate.user.id, "upload");
  if (!usage.ok) return usage.response;

  let ok = false;
  let totals = { inputTokens: 0, outputTokens: 0, cachedTokens: 0, costUsd: 0 };
  try {
    const read = await readBoard({ bytes: file?.bytes ?? null, redo }, { client: createOpenRouterClient(apiKey) });
    totals = read.totals;
    if (!read.result.ok) {
      console.info(`[StatCast] Board read: ${read.result.code}.`);
      return fail(422, read.result.code);
    }
    ok = true;
    return Response.json({ facts: read.result.facts, notDone: read.result.notDone }, { headers: NO_STORE });
  } catch {
    console.error("[StatCast] Board read failed unexpectedly.");
    return fail(500, "ai_failed");
  } finally {
    await finishUsage(gate.user.id, usage.ticket, { ok, provider: "openrouter", ...totals });
  }
}
