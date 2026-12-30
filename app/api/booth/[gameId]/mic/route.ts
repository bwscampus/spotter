import { setMic } from "@/lib/server/booth/bus";
import { requireApprovedUser } from "@/lib/server/auth";
import { boothRole } from "@/lib/server/repo/booth";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { readJsonBody } from "@/lib/usage/body";

// =============================================================================
// POST { on }: whether this laptop's mic is on, so the other boards in the
// booth say so beside the person's name (Jed, Dec 30). Sent when the mic
// changes and on every new stream, never from the voice path. Relayed, and
// held in memory only while they're here: nothing is stored, and no sound or
// words are sent. Only the host or an active partner of a game that's on.
// =============================================================================

const fail = (status: number, code: string) => Response.json({ ok: false, code }, { status, headers: NO_STORE });

export async function POST(request: Request, ctx: RouteContext<"/api/booth/[gameId]/mic">) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  const { gameId } = await ctx.params;
  const body = await readJsonBody(request, 256);
  const on = body.kind === "ok" ? (body.value as { on?: unknown } | null)?.on : undefined;
  if (typeof on !== "boolean") return fail(400, "unreadable");
  const role = await boothRole(gate.user.id, gameId);
  if (!role || role.state !== "on") return fail(404, "not_found");
  setMic(gameId, gate.user.id, role.name, on);
  return Response.json({ ok: true }, { headers: NO_STORE });
}
