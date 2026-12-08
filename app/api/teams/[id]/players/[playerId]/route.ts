import { cleanPlayerEdit } from "@/lib/players";
import { requireApprovedUser } from "@/lib/server/auth";
import { deletePlayer, updatePlayer } from "@/lib/server/repo/players";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { readJsonBody } from "@/lib/usage/body";
import { recordLater } from "@/lib/server/events";

// =============================================================================
// One player on one of the signed-in account's teams: PATCH saves a cell edit
// from the team page (or an undo or redo of one), DELETE removes the player.
// Another account's player, or one already gone, is 404.
// =============================================================================

const MAX_BODY_BYTES = 32 * 1024;
const NOT_SAVED = "That didn't save. Try again in a moment.";
const GONE = "That player is gone. Reload the page to see the team as it is.";

const fail = (status: number, code: string, error: string) => Response.json({ ok: false, code, error }, { status, headers: NO_STORE });

async function guard(request: Request): Promise<{ ok: false; response: Response } | { ok: true; userId: string }> {
  if (!isSameOrigin(request)) return { ok: false, response: forbidden() };
  const gate = await requireApprovedUser();
  if (!gate.ok) return { ok: false, response: gate.response };
  return { ok: true, userId: gate.user.id };
}

const logged = (what: string, error: unknown) => {
  // Codes only in the log (TECH_RULES 4).
  console.error(`[StatCast] Player not ${what} (${(error as { code?: string })?.code ?? "threw"}).`);
  return fail(500, "not_saved", NOT_SAVED);
};

export async function PATCH(request: Request, ctx: RouteContext<"/api/teams/[id]/players/[playerId]">) {
  const allowed = await guard(request);
  if (!allowed.ok) return allowed.response;
  const { id: teamId, playerId } = await ctx.params;

  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (body.kind !== "ok") return fail(400, "unreadable", NOT_SAVED);
  const edit = cleanPlayerEdit((body.value as { patch?: unknown } | null)?.patch);
  if (!edit.ok) return fail(400, "invalid", edit.message);

  try {
    if (!(await updatePlayer(allowed.userId, teamId, playerId, edit.patch))) return fail(404, "not_found", GONE);
  } catch (error) {
    return logged("saved", error);
  }
  recordLater(allowed.userId, "board_edited", { how: "edit" });
  return Response.json({ ok: true }, { headers: NO_STORE });
}

export async function DELETE(request: Request, ctx: RouteContext<"/api/teams/[id]/players/[playerId]">) {
  const allowed = await guard(request);
  if (!allowed.ok) return allowed.response;
  const { id: teamId, playerId } = await ctx.params;
  try {
    if (!(await deletePlayer(allowed.userId, teamId, playerId))) return fail(404, "not_found", GONE);
  } catch (error) {
    return logged("deleted", error);
  }
  recordLater(allowed.userId, "board_edited", { how: "remove" });
  return new Response(null, { status: 204, headers: NO_STORE });
}
