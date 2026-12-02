import { cleanReadFiles, cleanTeamChoice, planFirstTeam } from "@/lib/firstTeam";
import { requireApprovedUser } from "@/lib/server/auth";
import { saveFirstTeam } from "@/lib/server/firstTeam";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { readJsonBody } from "@/lib/usage/body";

// =============================================================================
// Onboarding screen 3's save (SPEC, User Onboarding): the team the person
// settled on, and what /api/uploads/read found in their files, become the
// first team, its players, stat lines and schedule. Answers its first board.
// Nothing from the files is kept but what's saved to the team (TECH_RULES 3).
// =============================================================================

/** Ten files of players, stats and games, as JSON: far past any real upload. */
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const SAVE_FAILED = "That didn't save. Try again in a moment.";

function fail(status: number, code: string, error: string): Response {
  return Response.json({ ok: false, code, error }, { status, headers: NO_STORE });
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;

  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (body.kind === "too_large") return fail(413, "too_large", SAVE_FAILED);
  if (body.kind !== "ok" || typeof body.value !== "object" || body.value === null) return fail(400, "unreadable", SAVE_FAILED);
  const { team, files, unread } = body.value as { team?: unknown; files?: unknown; unread?: unknown };

  const choice = cleanTeamChoice(team);
  if (!choice) return fail(400, "team_incomplete", "Add the team's name, mascot and sport first.");
  const planned = planFirstTeam(choice, cleanReadFiles(files), typeof unread === "number" && unread >= 0 ? Math.min(10, Math.floor(unread)) : 0);
  if (!planned.ok) return fail(422, "no_roster", "We couldn't find a roster in those files. A PDF, a photo of the roster or a spreadsheet works best.");

  const saved = await saveFirstTeam(gate.user.id, planned.plan);
  if (!saved.ok) return fail(saved.message ? 409 : 500, "not_saved", saved.message ?? SAVE_FAILED);
  console.info(`[StatCast] First team saved: ${planned.plan.players.length} players, ${planned.plan.schedule.length} games.`);
  return Response.json({ ok: true, board: planned.plan.board, teamId: saved.teamId }, { headers: NO_STORE });
}
