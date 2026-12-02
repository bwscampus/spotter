import type { FirstTeamPlan } from "@/lib/firstTeam";
import { withTransaction, type Queryable } from "./db";

// =============================================================================
// Saves onboarding screen 3's first team: the team and its players
// (public.save_roster), its schedule (public.set_schedule) and the mark that
// screen 3 is done (users.first_roster_at, 0044), all or nothing. Only for the
// signed-in account: the id is the session's (TECH_RULES 7).
// =============================================================================

export type SaveFirstTeam = { ok: true; teamId: string } | { ok: false; message: string | null };

/** A database refusal written for people (raise exception in the SQL functions): its message, else null. */
function sayable(error: unknown): string | null {
  const err = error as { code?: string; message?: string };
  return err?.code === "P0001" && typeof err.message === "string" ? err.message : null;
}

export async function saveFirstTeam(
  userId: string,
  plan: FirstTeamPlan,
  run: (fn: (client: Queryable) => Promise<string>) => Promise<string> = withTransaction,
): Promise<SaveFirstTeam> {
  try {
    const teamId = await run(async (client) => {
      const {
        rows: [{ id }],
      } = await client.query<{ id: string }>("select public.save_roster($1, $2, $3) as id", [
        userId,
        JSON.stringify(plan.roster),
        JSON.stringify(plan.players),
      ]);
      if (plan.schedule.length > 0) await client.query("select public.set_schedule($1, $2, $3)", [userId, id, JSON.stringify(plan.schedule)]);
      await client.query("update users set first_roster_at = coalesce(first_roster_at, now()), updated_at = now() where id = $1", [userId]);
      return id;
    });
    return { ok: true, teamId };
  } catch (error) {
    // Codes only in the log (TECH_RULES 4): never the team or a player.
    console.error(`[StatCast] First team not saved (${(error as { code?: string })?.code ?? "threw"}).`);
    return { ok: false, message: sayable(error) };
  }
}
