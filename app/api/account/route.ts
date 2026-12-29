import { connection } from "next/server";
import { isDisplayMode } from "@/lib/displayMode";
import { cleanAboutYou } from "@/lib/onboarding";
import { requireApprovedUser, requireUser } from "@/lib/server/auth";
import { deleteAccount, getAccount, updateAccount, type AccountPatch } from "@/lib/server/repo/account";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { readJsonBody } from "@/lib/usage/body";

// =============================================================================
// The profile window's data (SPEC, Top-Right Corner Profile; Jed, Dec 2). GET
// reads the signed-in account; PATCH saves any of { aboutYou, mode,
// reminderEmails, recapEmails, tipsEmails }. Only ever the session's own account.
// =============================================================================

const MAX_BODY_BYTES = 8 * 1024;
const NOT_SAVED = "That didn't save. Try again in a moment.";
const fail = (status: number, code: string, error: string) => Response.json({ ok: false, code, error }, { status, headers: NO_STORE });

export async function GET() {
  await connection();
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  try {
    const now = Date.now();
    const account = await getAccount(gate.user.id, now);
    if (!account) return fail(404, "not_found", "Your account wasn't found.");
    return Response.json({ ok: true, account: { ...account, now } }, { headers: NO_STORE });
  } catch (error) {
    console.error(`[StatCast] Account not read (${(error as { code?: string })?.code ?? "threw"}).`);
    return fail(500, "not_read", "That didn't load. Try again in a moment.");
  }
}

export async function PATCH(request: Request) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;

  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (body.kind !== "ok" || typeof body.value !== "object" || body.value === null) return fail(400, "unreadable", NOT_SAVED);
  const value = body.value as Record<string, unknown>;
  const allowed = new Set(["aboutYou", "mode", "reminderEmails", "recapEmails", "tipsEmails"]);
  if (Object.keys(value).length === 0 || Object.keys(value).some((key) => !allowed.has(key))) return fail(400, "unreadable", NOT_SAVED);

  const patch: AccountPatch = {};
  if ("aboutYou" in value) {
    const clean = cleanAboutYou(value.aboutYou);
    if (!clean) return fail(400, "unreadable", NOT_SAVED);
    patch.aboutYou = clean;
  }
  if ("mode" in value) {
    if (!isDisplayMode(value.mode)) return fail(400, "unreadable", NOT_SAVED);
    patch.mode = value.mode;
  }
  for (const key of ["reminderEmails", "recapEmails", "tipsEmails"] as const) {
    if (!(key in value)) continue;
    if (typeof value[key] !== "boolean") return fail(400, "unreadable", NOT_SAVED);
    patch[key] = value[key] as boolean;
  }

  try {
    if (!(await updateAccount(gate.user.id, patch))) return fail(404, "not_found", "Your account wasn't found.");
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    console.error(`[StatCast] Account not saved (${(error as { code?: string })?.code ?? "threw"}).`);
    return fail(500, "not_saved", NOT_SAVED);
  }
}

/**
 * Delete my account: the body must be { confirm: "DELETE" }, what the person typed. Any
 * signed-in account may delete itself, a switched-off one too. The browser signs out after.
 */
export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireUser();
  if (!gate.ok) return gate.response;
  const body = await readJsonBody(request, 1024);
  if (body.kind !== "ok" || (body.value as { confirm?: unknown } | null)?.confirm !== "DELETE") {
    return fail(400, "not_confirmed", "Type DELETE to confirm.");
  }
  try {
    await deleteAccount(gate.user.id);
    console.info("[StatCast] An account was deleted.");
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    console.error(`[StatCast] Account not deleted (${(error as { code?: string })?.code ?? "threw"}).`);
    return fail(500, "not_deleted", "Your account wasn't deleted. Try again in a moment.");
  }
}
