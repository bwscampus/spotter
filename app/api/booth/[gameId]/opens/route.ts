import { publish } from "@/lib/server/booth/bus";
import { requireApprovedUser } from "@/lib/server/auth";
import { boothRole } from "@/lib/server/repo/booth";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { readJsonBody } from "@/lib/usage/body";

// =============================================================================
// POST { playerIds }: tiles this laptop opened, by tap or by voice, for the
// other laptops in the booth (SPEC, Booth Partner Invite: a name either of
// you says opens on both boards). Sent after paint, never from the voice
// path. Relayed and forgotten: nothing is stored. Only the host or an active
// partner of a game that's on; anyone else is a 404.
// =============================================================================

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A board holds three open tiles; a few more covers a burst sent together. */
const MAX_IDS = 6;

const fail = (status: number, code: string) => Response.json({ ok: false, code }, { status, headers: NO_STORE });

export async function POST(request: Request, ctx: RouteContext<"/api/booth/[gameId]/opens">) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  const { gameId } = await ctx.params;
  const body = await readJsonBody(request, 2048);
  const ids = body.kind === "ok" ? (body.value as { playerIds?: unknown })?.playerIds : undefined;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_IDS || !ids.every((id) => typeof id === "string" && UUID.test(id))) {
    return fail(400, "unreadable");
  }
  const role = await boothRole(gate.user.id, gameId);
  if (!role || role.state !== "on") return fail(404, "not_found");
  for (const playerId of ids as string[]) publish(gameId, { type: "open", playerId: playerId.toLowerCase(), by: role.name }, { except: gate.user.id });
  return Response.json({ ok: true }, { headers: NO_STORE });
}
