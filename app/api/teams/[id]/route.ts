import { requireApprovedUser } from "@/lib/server/auth";
import { deleteTeam, updateTeamNotes } from "@/lib/server/repo/teams";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { cleanTeamNotesPatch } from "@/lib/teamNotes";
import { readJsonBody } from "@/lib/usage/body";

// =============================================================================
// One of the signed-in account's teams. DELETE: the Teams tab's Delete, sent
// once its undo line has closed, or as the page is left (fetch keepalive).
// PATCH: the team page's color, coach line and storylines, or one of its boxes removed
// (Jed, Dec 3, 29 and 30). Another
// account's team, or one already gone, is 404.
// =============================================================================

const NOT_SAVED = "That didn't save. Try again in a moment.";

export async function PATCH(request: Request, ctx: RouteContext<"/api/teams/[id]">) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;
  const body = await readJsonBody(request, 16 * 1024);
  const patch = body.kind === "ok" ? cleanTeamNotesPatch(body.value) : null;
  if (!patch) {
    return Response.json(
      { ok: false, code: "bad_notes", error: "Up to 8 storylines, each under 120 characters, and a coach's name under 80." },
      { status: 400, headers: NO_STORE },
    );
  }
  try {
    const saved = await updateTeamNotes(gate.user.id, id, patch);
    if (!saved) return Response.json({ ok: false, code: "not_found", error: "That team is gone." }, { status: 404, headers: NO_STORE });
    return Response.json({ ok: true, ...saved }, { headers: NO_STORE });
  } catch (error) {
    // Codes only in the log (TECH_RULES 4).
    console.error(`[StatCast] Team notes not saved (${(error as { code?: string })?.code ?? "threw"}).`);
    return Response.json({ ok: false, code: "not_saved", error: NOT_SAVED }, { status: 500, headers: NO_STORE });
  }
}

export async function DELETE(request: Request, ctx: RouteContext<"/api/teams/[id]">) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;
  try {
    const deleted = await deleteTeam(gate.user.id, id);
    if (deleted === "live") {
      const error = "That team is in a live game. End the game first, then delete the team.";
      return Response.json({ ok: false, code: "live", error }, { status: 409, headers: NO_STORE });
    }
    if (!deleted) {
      return Response.json({ ok: false, code: "not_found", error: "That team is already gone." }, { status: 404, headers: NO_STORE });
    }
  } catch (error) {
    // Codes only in the log (TECH_RULES 4).
    console.error(`[StatCast] Team not deleted (${(error as { code?: string })?.code ?? "threw"}).`);
    return Response.json({ ok: false, code: "not_deleted", error: "That team wasn't deleted. Try again in a moment." }, { status: 500, headers: NO_STORE });
  }
  return new Response(null, { status: 204, headers: NO_STORE });
}
