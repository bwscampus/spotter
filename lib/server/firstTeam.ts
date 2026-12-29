import type { FirstTeamPlan } from "@/lib/firstTeam";
import { withTransaction, type Queryable } from "./db";

// =============================================================================
// Saves a team made from an upload (onboarding screen 3, and Teams before
// there's a team): the team and its players (public.save_roster), its
// schedule (public.set_schedule), when each was saved (0045), its storylines
// and coach (0050), its boxes (0062) and the mark
// that screen 3 is done (users.first_roster_at, 0044), all or nothing. Only
// for the signed-in account: the id is the session's (TECH_RULES 7).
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
      // When each part was saved, for the Teams tab's eight-day warning (0045). The players and their stats are replaced whole.
      const hasStats = plan.players.some((player) => player.season_lines.length > 0);
      await client.query(
        `update rosters
            set roster_at = now(),
                stats_at = case when $3 then now() else null end,
                schedule_at = case when $4 then now() else schedule_at end,
                -- The team's storylines and coach, when the files had some (0050).
                storylines = case when cardinality($5::text[]) > 0 then $5::text[] else storylines end,
                -- When they came, for a storyline's "From" line (0051).
                storylines_at = case when cardinality($5::text[]) > 0 then now() else storylines_at end,
                coach = coalesce($6, coach),
                cards = case when jsonb_array_length($7::jsonb) > 0 then $7::jsonb else cards end
          where id = $1 and owner_id = $2`,
        [id, userId, hasStats, plan.schedule.length > 0, plan.storylines ?? [], plan.coach ?? null, JSON.stringify(plan.cards ?? [])],
      );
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
