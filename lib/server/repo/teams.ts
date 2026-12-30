import type { TeamNotes, TeamNotesPatch } from "@/lib/teamNotes";
import type { TeamRow } from "@/lib/teams";
import { query, queryOne, type Queryable } from "../db";

// =============================================================================
// The signed-in account's teams (rosters), for the Teams tab and the team
// page. Every function takes the owner's id first and filters by it: another
// account's team is never read or deleted, and its id reads as not found.
// =============================================================================

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** True for something shaped like a team id, so a stray path never reaches the database. */
export function isTeamId(value: string): boolean {
  return UUID.test(value);
}

type Row = {
  id: string;
  school: string;
  mascot: string | null;
  sport: string;
  season: string | null;
  color: string | null;
  updated_at: Date;
  roster_at: Date | null;
  stats_at: Date | null;
  schedule_at: Date | null;
  has_roster: boolean;
  has_stats: boolean;
  has_schedule: boolean;
  games_called: number;
};

const iso = (at: Date | null, fallback: Date) => (at ?? fallback).toISOString();

/** Every team the owner has, with what the Teams tab shows. Games called: ended games the team played in. */
export async function listTeams(ownerId: string, client?: Queryable): Promise<TeamRow[]> {
  const sql = `
    select r.id, r.school, r.mascot, r.sport, r.season, r.primary_color as color, r.updated_at,
           r.roster_at, r.stats_at, r.schedule_at,
           exists (select 1 from roster_players p where p.roster_id = r.id) as has_roster,
           exists (
             select 1 from roster_players p
              where p.roster_id = r.id and (cardinality(p.season_lines) > 0 or p.season_stats is not null)
           ) as has_stats,
           exists (select 1 from schedule_games g where g.team_id = r.id) as has_schedule,
           (select count(*)::int from called_games c
             where c.owner_id = r.owner_id and c.status = 'ended' and r.id in (c.home_roster_id, c.away_roster_id)) as games_called
      from rosters r
     where r.owner_id = $1`;
  const rows = await query<Row>(sql, [ownerId], client);
  return rows.map((row) => ({
    id: row.id,
    school: row.school,
    mascot: row.mascot,
    sport: row.sport,
    season: row.season,
    color: row.color,
    roster: { has: row.has_roster, at: row.has_roster ? iso(row.roster_at, row.updated_at) : null },
    stats: { has: row.has_stats, at: row.has_stats ? iso(row.stats_at, row.updated_at) : null },
    schedule: { has: row.has_schedule, at: row.has_schedule ? iso(row.schedule_at, row.updated_at) : null },
    gamesCalled: row.games_called,
    updatedAt: row.updated_at.toISOString(),
  }));
}

export interface TeamDetail extends TeamNotes {
  id: string;
  school: string;
  mascot: string | null;
  sport: string;
  season: string | null;
}

/** One of the owner's teams, by id, with its coach and storylines (0050), or null. */
export async function getTeam(ownerId: string, teamId: string, client?: Queryable): Promise<TeamDetail | null> {
  if (!isTeamId(teamId)) return null;
  const sql = "select id, school, mascot, sport, season, primary_color as color, coach, storylines, cards from rosters where owner_id = $1 and id = $2";
  return queryOne<TeamDetail>(sql, [ownerId, teamId], client);
}

/** Changes the team's color, coach or storylines, or takes off one of its boxes (the patch is already checked, lib/teamNotes.ts). Null when the owner has no such team. */
export async function updateTeamNotes(ownerId: string, teamId: string, patch: TeamNotesPatch, client?: Queryable): Promise<TeamNotes | null> {
  if (!isTeamId(teamId)) return null;
  return queryOne<TeamNotes>(
    `update rosters
        set coach = case when $3 then $4 else coach end,
            storylines = case when $5 then $6::text[] else storylines end,
            storylines_at = case when $5 then now() else storylines_at end,
            primary_color = case when $7 then $8 else primary_color end,
            cards = case when cards -> $9::int ->> 'title' = $10 then cards - $9::int else cards end,
            updated_at = now()
      where owner_id = $1 and id = $2
      returning primary_color as color, coach, storylines, cards`,
    [
      ownerId,
      teamId,
      "coach" in patch,
      patch.coach ?? null,
      "storylines" in patch,
      patch.storylines ?? [],
      "color" in patch,
      patch.color ?? null,
      patch.removeCard?.at ?? null,
      patch.removeCard?.title ?? null,
    ],
    client,
  );
}

/**
 * Deletes one of the owner's teams, its players and schedule (they cascade).
 * Games already called keep their history: their team ids go null (0003).
 * False when the owner has no such team.
 */
export async function deleteTeam(ownerId: string, teamId: string, client?: Queryable): Promise<boolean> {
  if (!isTeamId(teamId)) return false;
  const rows = await query("delete from rosters where owner_id = $1 and id = $2 returning id", [ownerId, teamId], client);
  return rows.length > 0;
}
