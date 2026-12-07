import { createOpenRouterClient } from "@/lib/ai/openrouter";
import { requireVerifiedUser } from "@/lib/server/auth";
import { recordLater } from "@/lib/server/events";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { beginUsage, finishUsage } from "@/lib/server/usage";
import { readUpload, type UploadItem } from "@/lib/upload/read";
import { readUploadForm } from "@/lib/upload/multipart";
import { MAX_TEXT_CHARS } from "@/lib/upload/types";

// =============================================================================
// The upload engine (Phase 3; SPEC, Individual Team Section: Upload): one box,
// and Sonnet 5.5 works out what each file is. POST multipart with up to ten
// `file` fields (20 MB each, 90 MB together) and an optional `text` field
// (pasted text). Answers what each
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

const TOO_BIG = "That's more than we can read at once. Upload up to 90 MB at a time, and 20 MB a file.";
const UNREADABLE = "That upload didn't come through. Try again.";
const TEXT_TOO_LONG = "That's too much text to paste at once. Upload it as a file instead.";

/** The files' bytes and the pasted text, or the response that turns them away. */
async function readItems(request: Request): Promise<{ items: UploadItem[] } | Response> {
  const form = await readUploadForm(request);
  if (form.kind === "too_large") return fail(413, "upload_too_large", TOO_BIG);
  if (form.kind === "too_many_files") return fail(413, "too_many_files", "Upload up to 10 files at a time.");
  if (form.kind === "text_too_long") return fail(413, "text_too_long", TEXT_TOO_LONG);
  if (form.kind !== "ok") return fail(400, "upload_unreadable", UNREADABLE);

  const pasted = form.text?.trim() ?? "";
  if (pasted.length > MAX_TEXT_CHARS) return fail(413, "text_too_long", TEXT_TOO_LONG);
  // The bytes only: a file's name and type are never read.
  const items: UploadItem[] = [...form.files];
  if (pasted !== "") items.push({ bytes: new TextEncoder().encode(pasted), pasted: true });
  if (items.length === 0) return fail(400, "nothing_to_read", "Add a file or paste some text first.");
  return { items };
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbidden();

  const gate = await requireVerifiedUser();
  if (!gate.ok) return gate.response;

  const read = await readItems(request);
  if (read instanceof Response) return read;
  const { items } = read;

  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    console.error("[StatCast] Upload refused: OPENROUTER_API_KEY is not set.");
    return fail(503, "not_set_up", "Uploads aren't available right now. Try again in a few minutes.");
  }

  const usage = await beginUsage(gate.user.id, "upload");
  if (!usage.ok) return usage.response;

  let ok = false;
  const startedAt = Date.now();
  let totals = { inputTokens: 0, outputTokens: 0, cachedTokens: 0, costUsd: 0 };
  try {
    const read = await readUpload(items, { client: createOpenRouterClient(apiKey) });
    totals = read.totals;
    ok = read.result.files.some((file) => file.ok);
    const failed = read.result.files.length - read.result.files.filter((file) => file.ok).length;
    console.info(`[StatCast] Upload read: ${read.result.files.length} files, ${failed} not read, ${read.result.problems.length} problems.`);
    recordLater(gate.user.id, "roster_uploaded", {
      files: read.result.files.length,
      not_read: failed,
      ok,
      seconds: Math.round((Date.now() - startedAt) / 1000),
    });
    return Response.json(read.result, { headers: NO_STORE });
  } catch {
    console.error("[StatCast] Upload failed unexpectedly.");
    return fail(500, "upload_failed", "Something went wrong reading that. Try again in a moment.");
  } finally {
    await finishUsage(gate.user.id, usage.ticket, { ok, provider: "openrouter", ...totals });
  }
}
