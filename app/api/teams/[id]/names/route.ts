import { requireApprovedUser } from "@/lib/server/auth";
import { namesFor } from "@/lib/server/repo/games";
import { NO_STORE } from "@/lib/server/request";

// =============================================================================
// One of the signed-in account's teams, as Create Game's "Same or similar
// names" needs it: each player's id, number, name, how often their name comes
// up in a game, and first stat line. Another account's team is a 404.
// =============================================================================

export async function GET(_request: Request, ctx: RouteContext<"/api/teams/[id]/names">) {
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;
  try {
    const players = await namesFor(gate.user.id, id);
    if (!players) return Response.json({ ok: false, code: "not_found", error: "That team is gone." }, { status: 404, headers: NO_STORE });
    return Response.json({ ok: true, players }, { headers: NO_STORE });
  } catch (error) {
    console.error(`[StatCast] Team names not read (${(error as { code?: string })?.code ?? "threw"}).`);
    return Response.json({ ok: false, code: "not_read", error: "That didn't load. Try again in a moment." }, { status: 500, headers: NO_STORE });
  }
}
