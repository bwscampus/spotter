import { requireApprovedUser } from "@/lib/server/auth";
import { publish } from "@/lib/server/booth/bus";
import { hostWithPartners } from "@/lib/server/repo/booth";
import { deleteGame, getScheduledGame, setReminders, updateScheduledGame } from "@/lib/server/repo/games";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { cleanSchedule, SCHEDULE_ERRORS } from "@/lib/scheduleGame";
import { readJsonBody } from "@/lib/usage/body";

// =============================================================================
// One of the signed-in account's games (Games tab, Create Game; Jed, Dec 2):
// DELETE removes it; PATCH { reminders } flips its reminder emails, and a
// PATCH with Create Game's Schedule body changes a scheduled game. Another
// account's game, or a malformed id, is a 404 (TECH_RULES 7).
// =============================================================================

// The storyline setup can run to 24,000 characters (0051).
const MAX_BODY_BYTES = 64 * 1024;

const fail = (status: number, code: string, error: string) => Response.json({ ok: false, code, error }, { status, headers: NO_STORE });
const GONE = "That game is gone.";

export async function DELETE(request: Request, ctx: RouteContext<"/api/games/[id]">) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;
  try {
    // Read before the delete takes the memberships with it: partners' boards hear the game is over.
    const host = await hostWithPartners(gate.user.id, id);
    if (!(await deleteGame(gate.user.id, id))) return fail(404, "not_found", GONE);
    if (host) publish(id, { type: "ended", by: host }, { except: gate.user.id });
    return Response.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    console.error(`[StatCast] Game not deleted (${(error as { code?: string })?.code ?? "threw"}).`);
    return fail(500, "not_deleted", "That didn't delete. Try again in a moment.");
  }
}

export async function PATCH(request: Request, ctx: RouteContext<"/api/games/[id]">) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  const { id } = await ctx.params;

  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (body.kind !== "ok" || typeof body.value !== "object" || body.value === null) return fail(400, "unreadable", SCHEDULE_ERRORS.unreadable);
  const value = body.value as Record<string, unknown>;

  try {
    if ("reminders" in value) {
      if (typeof value.reminders !== "boolean" || Object.keys(value).length !== 1) return fail(400, "unreadable", SCHEDULE_ERRORS.unreadable);
      if (!(await setReminders(gate.user.id, id, value.reminders))) return fail(404, "not_found", GONE);
      return Response.json({ ok: true }, { headers: NO_STORE });
    }
    // A game whose start has passed can still be changed, keeping its time: "now" is never later than its own start.
    const saved = await getScheduledGame(gate.user.id, id);
    if (!saved) return fail(404, "not_found", GONE);
    const clean = cleanSchedule(value, Math.min(Date.now(), Date.parse(saved.startsAt)));
    if (!clean.ok) return fail(400, clean.code, SCHEDULE_ERRORS[clean.code]);
    if (!(await updateScheduledGame(gate.user.id, id, clean.game))) return fail(404, "not_found", "That game or one of its teams is gone.");
    return Response.json({ ok: true, id }, { headers: NO_STORE });
  } catch (error) {
    console.error(`[StatCast] Game not changed (${(error as { code?: string })?.code ?? "threw"}).`);
    return fail(500, "not_saved", SCHEDULE_ERRORS.unreadable);
  }
}
