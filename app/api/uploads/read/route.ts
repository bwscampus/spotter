import { createOpenRouterClient } from "@/lib/ai/openrouter";
import { requireVerifiedUser } from "@/lib/server/auth";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { beginUsage, finishUsage } from "@/lib/server/usage";
import { readUpload, type UploadItem } from "@/lib/upload/read";
import { MAX_BODY_BYTES, MAX_FILES, MAX_TEXT_CHARS } from "@/lib/upload/types";
import { readFormBody } from "@/lib/usage/body";

// =============================================================================
// The upload engine (Phase 3; SPEC, Individual Team Section: Upload): one box,
// and Sonnet 5.5 works out what each file is. POST multipart with up to ten
// `file` fields and an optional `text` field (pasted text). Answers what each
// file held (roster, stats, schedule, or a mix) and the problems across them.
//
// TECH_RULES 3: every file is read in memory and never stored, and its name
// is never read. TECH_RULES 4: logs carry codes and counts only. It spends
// money, so it runs behind the same-origin check, the verified-account gate
// and the spend guard (public.usage_begin, route "upload").
// =============================================================================

/** Each file's call has 85 s (lib/upload/read.ts); Cloudflare cuts a request at about 100 s. */
export const maxDuration = 95;

function fail(status: number, code: string, error: string): Response {
  return Response.json({ code, error }, { status, headers: NO_STORE });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbidden();

  const gate = await requireVerifiedUser();
  if (!gate.ok) return gate.response;

  const body = await readFormBody(request, MAX_BODY_BYTES);
  if (body.kind === "too_large") return fail(413, "upload_too_large", "That's more than we can read at once. Upload up to 10 files of 20 MB each.");
  if (body.kind !== "ok") return fail(400, "upload_unreadable", "That upload didn't come through. Try again.");

  const files = body.value.getAll("file");
  if (files.some((entry) => typeof entry === "string")) return fail(400, "upload_unreadable", "That upload didn't come through. Try again.");
  if (files.length > MAX_FILES) return fail(413, "too_many_files", "Upload up to 10 files at a time.");
  const text = body.value.get("text");
  if (text !== null && typeof text !== "string") return fail(400, "upload_unreadable", "That upload didn't come through. Try again.");
  const pasted = text?.trim() ?? "";
  if (pasted.length > MAX_TEXT_CHARS) return fail(413, "text_too_long", "That's too much text to paste at once. Upload it as a file instead.");

  const items: UploadItem[] = [];
  // The bytes only: a File's name and type are never read.
  for (const file of files as Blob[]) items.push({ bytes: new Uint8Array(await file.arrayBuffer()) });
  if (pasted !== "") items.push({ bytes: new TextEncoder().encode(pasted), pasted: true });
  if (items.length === 0) return fail(400, "nothing_to_read", "Add a file or paste some text first.");

  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    console.error("[StatCast] Upload refused: OPENROUTER_API_KEY is not set.");
    return fail(503, "not_set_up", "Uploads aren't available right now. Try again in a few minutes.");
  }

  const usage = await beginUsage(gate.user.id, "upload");
  if (!usage.ok) return usage.response;

  let ok = false;
  let totals = { inputTokens: 0, outputTokens: 0, cachedTokens: 0, costUsd: 0 };
  try {
    const read = await readUpload(items, { client: createOpenRouterClient(apiKey) });
    totals = read.totals;
    ok = read.result.files.some((file) => file.ok);
    const failed = read.result.files.length - read.result.files.filter((file) => file.ok).length;
    console.info(`[StatCast] Upload read: ${read.result.files.length} files, ${failed} not read, ${read.result.problems.length} problems.`);
    return Response.json(read.result, { headers: NO_STORE });
  } catch {
    console.error("[StatCast] Upload failed unexpectedly.");
    return fail(500, "upload_failed", "Something went wrong reading that. Try again in a moment.");
  } finally {
    await finishUsage(gate.user.id, usage.ticket, { ok, provider: "openrouter", ...totals });
  }
}
