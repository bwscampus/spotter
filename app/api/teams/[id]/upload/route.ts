import { cleanReadFiles } from "@/lib/firstTeam";
import { requireApprovedUser } from "@/lib/server/auth";
import { recordLater } from "@/lib/server/events";
import { NO_STORE, forbidden, isSameOrigin } from "@/lib/server/request";
import { lookAtRoster, updateTeamFromFiles, type TeamUpdateFailure } from "@/lib/server/teamUpdate";
import { readJsonBody } from "@/lib/usage/body";

// =============================================================================
// The team page's upload, after /api/uploads/read: what the engine found goes
// on this team (lib/teamUpdate.ts), as a new roster or added to it (Jed, Dec
// 1). What the browser sends back is checked again (cleanReadFiles), since the
// server kept nothing between the read and this save (TECH_RULES 3).
// =============================================================================

/** Ten files of players, stats and games, as JSON: far past any real upload. */
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const NOT_SAVED = "That didn't save. Try again in a moment.";

const fail = (status: number, code: string, error: string) => Response.json({ ok: false, code, error }, { status, headers: NO_STORE });

const MESSAGES = {
  not_found: "That team is gone.",
  nothing_usable: "Nothing in that file could be used for this team. A roster, stats or a schedule works best.",
  other_team: "That file looks like it's for another team, so nothing was changed. You can add that team on the Teams page.",
  no_roster: "This team has no players yet. Drop its roster or season stats first.",
} as const;

/** board_built's seconds from the browser (from the drop to the board): a whole number up to an hour, or nothing. */
const boardSeconds = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.min(3600, Math.round(value)) : null);

export async function POST(request: Request, ctx: RouteContext<"/api/teams/[id]/upload">) {
  if (!isSameOrigin(request)) return forbidden();
  const gate = await requireApprovedUser();
  if (!gate.ok) return gate.response;
  const { id: teamId } = await ctx.params;

  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (body.kind === "too_large") return fail(413, "too_large", NOT_SAVED);
  if (body.kind !== "ok" || typeof body.value !== "object" || body.value === null) return fail(400, "unreadable", NOT_SAVED);
  const { files, mode, seconds } = body.value as { files?: unknown; mode?: unknown; seconds?: unknown };

  const refused = (result: TeamUpdateFailure) => {
    if (result.code === "not_saved") return fail(result.message ? 409 : 500, "not_saved", result.message ?? NOT_SAVED);
    return fail(result.code === "not_found" ? 404 : 422, result.code, MESSAGES[result.code]);
  };
  // Before anything is saved: what a new roster would take off and change.
  if (mode === "look") {
    const look = await lookAtRoster(gate.user.id, teamId, cleanReadFiles(files));
    return look.ok ? Response.json(look, { headers: NO_STORE }) : refused(look);
  }

  const result = await updateTeamFromFiles(gate.user.id, teamId, cleanReadFiles(files), mode === "add" ? "add" : "replace");
  if (!result.ok) return refused(result);
  recordLater(gate.user.id, "board_built", { players: result.players.length, first: false, seconds: boardSeconds(seconds) });
  console.info(`[StatCast] Team updated: ${result.players.length} players, ${result.notes.length} notes.`);
  return Response.json({ ok: true, players: result.players, notes: result.notes, team: result.team }, { headers: NO_STORE });
}
