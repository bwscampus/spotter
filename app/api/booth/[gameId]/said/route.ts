import { readItemIds } from "@/lib/booth/wire";
import { publish } from "@/lib/server/booth/bus";
import { requireApprovedUser } from "@/lib/server/auth";
import { boothRole } from "@/lib/server/repo/booth";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { readJsonBody } from "@/lib/usage/body";

// =============================================================================
// POST { ids, past, ask }: what this laptop's announcer said out loud, by
// short id, so it goes gray on the other boards in the booth too (Jed, Jan 1).
// An id is 11 letters and digits each laptop works out from the game itself;
// the words never come here, and anything that isn't an id is refused. Sent
// after paint, never from the voice path. Relayed and forgotten: nothing is
// stored or logged, so a laptop that connects asks (`ask`) and the others
// answer with their lists (`past`). Only the host or an active partner of a
// game that's on; anyone else is a 404.
// =============================================================================

const fail = (status: number, code: string) => Response.json({ ok: false, code }, { status, headers: NO_STORE });

export async function POST(request: Request, ctx: RouteContext<"/api/booth/[gameId]/said">) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  const { gameId } = await ctx.params;
  const body = await readJsonBody(request, 8192);
  const sent = body.kind === "ok" ? (body.value as { ids?: unknown; past?: unknown; ask?: unknown } | null) : null;
  const ids = readItemIds(sent?.ids);
  if (!ids || (ids.length === 0 && sent?.ask !== true)) return fail(400, "unreadable");
  const role = await boothRole(gate.user.id, gameId);
  if (!role || role.state !== "on") return fail(404, "not_found");
  publish(gameId, { type: "said", ids, past: sent?.past === true, ask: sent?.ask === true }, { except: gate.user.id });
  return Response.json({ ok: true }, { headers: NO_STORE });
}
