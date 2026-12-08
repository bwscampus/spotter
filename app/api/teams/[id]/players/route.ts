import { cleanNewPlayer } from "@/lib/players";
import { requireApprovedUser } from "@/lib/server/auth";
import { addPlayer } from "@/lib/server/repo/players";
import { isTeamId } from "@/lib/server/repo/teams";
import { recordLater } from "@/lib/server/events";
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

  // A put-back carries the player's own id; anything that isn't one is refused here, not read as a missing team.
  if (id !== undefined && (typeof id !== "string" || !isTeamId(id))) return fail(400, "invalid", NOT_SAVED);
  try {
    const added = await addPlayer(gate.user.id, teamId, clean.player, id);
    if (!added) return fail(404, "not_found", "That team is gone.");
    recordLater(gate.user.id, "board_edited", { how: "add" });
    return Response.json({ ok: true, player: added }, { status: 201, headers: NO_STORE });
  } catch (error) {
    const code = (error as { code?: string })?.code;
    // Codes only in the log (TECH_RULES 4).
    console.error(`[StatCast] Player not added (${code ?? "threw"}).`);
    // 23505: that id is taken (the player is already back, from a second tab). The same answer as a missing
    // team, so it never tells whether an id exists in someone else's account (TECH_RULES 7).
    return code === "23505"
      ? fail(404, "not_found", "That player can't be put back. Reload the page to see the team as it is.")
      : fail(500, "not_saved", NOT_SAVED);
  }
}
