import { cleanNewPlayer } from "@/lib/players";
import { requireApprovedUser } from "@/lib/server/auth";
import { addPlayer } from "@/lib/server/repo/players";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { readJsonBody } from "@/lib/usage/body";

// =============================================================================
// Adds a player to one of the signed-in account's teams: the team page's Add
// player line, or an undone delete put back with its own id and place.
// =============================================================================

const MAX_BODY_BYTES = 32 * 1024;
const NOT_SAVED = "That didn't save. Try again in a moment.";

const fail = (status: number, code: string, error: string) => Response.json({ ok: false, code, error }, { status, headers: NO_STORE });

export async function POST(request: Request, ctx: RouteContext<"/api/teams/[id]/players">) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  const { id: teamId } = await ctx.params;

  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (body.kind !== "ok" || typeof body.value !== "object" || body.value === null) return fail(400, "unreadable", NOT_SAVED);
  const { player, id } = body.value as { player?: unknown; id?: unknown };
  const clean = cleanNewPlayer(player);
  if (!clean.ok) return fail(400, "invalid", clean.message);

  try {
    const added = await addPlayer(gate.user.id, teamId, clean.player, typeof id === "string" ? id : undefined);
    if (!added) return fail(404, "not_found", "That team is gone.");
    return Response.json({ ok: true, player: added }, { status: 201, headers: NO_STORE });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    // Codes only in the log (TECH_RULES 4).
    console.error(`[StatCast] Player not added (${code ?? "threw"}).`);
    // 23505: an undone delete whose player is already back (a second tab).
    return code === "23505" ? fail(409, "exists", "That player is already back.") : fail(500, "not_saved", NOT_SAVED);
  }
}
