import type { TeamCard } from "@/lib/yourBoard/contents";
import type { ScheduleRow } from "@/lib/firstTeam";
import type { PlayerRow } from "@/lib/players";
import type { TeamNotes } from "@/lib/teamNotes";
import { planTeamUpdate, type UpdateMode } from "@/lib/teamUpdate";
import type { ReadFile } from "@/lib/upload/problems";
import { withTransaction, type Queryable } from "./db";
import { listPlayers, savedPlayers } from "./repo/players";
import { isTeamId } from "./repo/teams";

// =============================================================================
// Saves a file dropped on a team's own page (lib/teamUpdate.ts plans it): the
// players through save_roster (every kept column sent, since it rewrites them
// all), the schedule through set_schedule, the dates from 0045, and the
// team's storylines, coach (0050) and boxes (0062), all or nothing. Only for the signed-in account's own team (TECH_RULES 7).
// =============================================================================

export type TeamUpdate =
  | { ok: true; players: PlayerRow[]; notes: string[]; team: TeamNotes }
  | { ok: false; code: "not_found" | "nothing_usable" | "other_team" | "no_roster" | "not_saved"; message: string | null };

type Team = {
  school: string;
  mascot: string | null;
  sport: string;
  gender: string | null;
  level: string | null;
  season: string | null;
  color: string | null;
  cards: TeamCard[];
};

/** A database refusal written for people (raise exception in the SQL functions), else null. */
function sayable(error: unknown): string | null {
  const err = error as { code?: string; message?: string };
  return err?.code === "P0001" && typeof err.message === "string" ? err.message : null;
}

class Stop extends Error {
  readonly result: TeamUpdate;
  constructor(result: TeamUpdate) {
    super("stop");
    this.result = result;
  }
}

export async function updateTeamFromFiles(
  ownerId: string,
  teamId: string,
  files: readonly ReadFile[],
  mode: UpdateMode,
  unread: number,
  run: <T>(fn: (client: Queryable) => Promise<T>) => Promise<T> = withTransaction,
): Promise<TeamUpdate> {
  if (!isTeamId(teamId)) return { ok: false, code: "not_found", message: null };
  try {
    return await run(async (client) => {
      const {
        rows: [team],
      } = await client.query<Team>(
        "select school, mascot, sport, gender, level, season, primary_color as color, cards from rosters where id = $1 and owner_id = $2 for update",
        [teamId, ownerId],
      );
      if (!team) throw new Stop({ ok: false, code: "not_found", message: null });

      const { rows: schedule } = await client.query<ScheduleRow>(
        `select to_char(game_date, 'YYYY-MM-DD') as game_date, opponent, site, team_score, opponent_score, is_league
           from schedule_games where owner_id = $1 and team_id = $2 order by game_date`,
        [ownerId, teamId],
      );
      const planned = planTeamUpdate({ ...team, schedule }, await savedPlayers(ownerId, teamId, client), files, mode, unread);
      if (!planned.ok) throw new Stop({ ok: false, code: planned.code, message: null });
      const { plan } = planned;

      if (plan.players) {
        await client.query("select public.save_roster($1, $2, $3)", [
          ownerId,
          JSON.stringify({
            id: teamId,
            school: team.school,
            mascot: team.mascot,
            sport: team.sport,
            gender: team.gender,
            level: team.level,
            season: team.season,
            ...(plan.color ? { primary_color: plan.color } : {}),
          }),
          JSON.stringify(plan.players),
        ]);
      }
      if (plan.schedule) await client.query("select public.set_schedule($1, $2, $3)", [ownerId, teamId, JSON.stringify(plan.schedule)]);
      const hasStats = (plan.players ?? []).some((player) => player.season_lines.length > 0 || player.season_stats !== null);
      await client.query(
        `update rosters
            set updated_at = now(),
                roster_at = case when $3 then now() else roster_at end,
                -- New stats date now; a new roster that leaves no stats clears it; otherwise it stays.
                stats_at = case when $4 then now() when $5 and not $6 then null else stats_at end,
                schedule_at = case when $7 then now() else schedule_at end,
                -- The team's storylines and coach only when the files had some (0050).
                storylines = coalesce($8::text[], storylines),
                -- When they came, for a storyline's "From" line (0051).
                storylines_at = case when $8::text[] is null then storylines_at else now() end,
                coach = coalesce($9, coach),
                cards = coalesce($10::jsonb, cards)
          where id = $1 and owner_id = $2`,
        [
          teamId,
          ownerId,
          plan.rosterChanged,
          plan.statsChanged,
          plan.players !== null,
          hasStats,
          plan.schedule !== null,
          plan.storylines,
          plan.coach,
          plan.cards && JSON.stringify(plan.cards),
        ],
      );
      const {
        rows: [saved],
      } = await client.query<TeamNotes>("select primary_color as color, coach, storylines, cards from rosters where id = $1 and owner_id = $2", [
        teamId,
        ownerId,
      ]);
      return { ok: true as const, players: await listPlayers(ownerId, teamId, client), notes: plan.notes, team: saved };
    });
  } catch (error) {
    if (error instanceof Stop) return error.result;
    // Codes only in the log (TECH_RULES 4): never the team or a player.
    console.error(`[StatCast] Team not updated (${(error as { code?: string })?.code ?? "threw"}).`);
    return { ok: false, code: "not_saved", message: sayable(error) };
  }
}
