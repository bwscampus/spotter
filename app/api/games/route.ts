import { requireApprovedUser } from "@/lib/server/auth";
import { recordLater } from "@/lib/server/events";
import { scheduleGame } from "@/lib/server/repo/games";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { cleanSchedule, SCHEDULE_ERRORS } from "@/lib/scheduleGame";
import { readJsonBody } from "@/lib/usage/body";

// =============================================================================
// Create Game's Schedule (SPEC, Create Game; Jed, Dec 2): saves the game as a
// draft with its start time. Both teams must be the signed-in account's;
// anyone else's id is a 404 (TECH_RULES 7).
// =============================================================================

// The storyline setup can run to 24,000 characters (0051).
const MAX_BODY_BYTES = 64 * 1024;

const fail = (status: number, code: string, error: string) => Response.json({ ok: false, code, error }, { status, headers: NO_STORE });

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;

  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (body.kind !== "ok") return fail(400, "unreadable", SCHEDULE_ERRORS.unreadable);
  const clean = cleanSchedule(body.value, Date.now());
  if (!clean.ok) return fail(400, clean.code, SCHEDULE_ERRORS[clean.code]);

  try {
    const saved = await scheduleGame(gate.user.id, clean.game);
    if (!saved) return fail(404, "not_found", "One of those teams is gone.");
    recordLater(gate.user.id, "game_created", {}, saved.id);
    recordLater(gate.user.id, "game_scheduled", {}, saved.id);
    return Response.json({ ok: true, id: saved.id }, { status: 201, headers: NO_STORE });
  } catch (error) {
    // Codes only in the log (TECH_RULES 4).
    console.error(`[StatCast] Game not scheduled (${(error as { code?: string })?.code ?? "threw"}).`);
    return fail(500, "not_saved", SCHEDULE_ERRORS.unreadable);
  }
}
