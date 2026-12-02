import { requireApprovedUser } from "@/lib/server/auth";
import { deleteTeam } from "@/lib/server/repo/teams";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";

// =============================================================================
// Deletes one of the signed-in account's teams (the Teams tab's Delete, sent
// once its undo line has closed, or as the page is left: fetch keepalive).
// Another account's team, or one already gone, is 404.
// =============================================================================

export async function DELETE(request: Request, ctx: RouteContext<"/api/teams/[id]">) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;
  try {
    if (!(await deleteTeam(gate.user.id, id))) {
      return Response.json({ ok: false, code: "not_found", error: "That team is already gone." }, { status: 404, headers: NO_STORE });
    }
  } catch (error) {
    // Codes only in the log (TECH_RULES 4).
    console.error(`[StatCast] Team not deleted (${(error as { code?: string })?.code ?? "threw"}).`);
    return Response.json({ ok: false, code: "not_deleted", error: "That team wasn't deleted. Try again in a moment." }, { status: 500, headers: NO_STORE });
  }
  return new Response(null, { status: 204, headers: NO_STORE });
}
