-- The Teams tab (Dec 1; SPEC, Home Screen, "Teams"): when each of a team's
-- roster, stats and schedule was last saved, for the orange warning on
-- anything more than eight days old. rosters.updated_at moves on any change,
-- so it can't say which part is old.
--
-- Null when the team doesn't have that part. Written by the app in the same
-- transaction as the save (lib/server/firstTeam.ts), since save_roster and
-- set_schedule have one caller each.
--
-- Existing teams: each part they already have is dated from the team's last
-- change, and the schedule from its newest game row.

alter table rosters
  add column roster_at timestamptz,
  add column stats_at timestamptz,
  add column schedule_at timestamptz;

comment on column rosters.roster_at is 'When the players were last saved. Null: no players.';
comment on column rosters.stats_at is 'When the players'' season stats were last saved. Null: no stats.';
comment on column rosters.schedule_at is 'When the schedule was last saved. Null: no schedule.';

update rosters r
   set roster_at = r.updated_at
 where exists (select 1 from roster_players p where p.roster_id = r.id);

update rosters r
   set stats_at = r.updated_at
 where exists (
   select 1 from roster_players p
    where p.roster_id = r.id and (cardinality(p.season_lines) > 0 or p.season_stats is not null)
 );

update rosters r
   set schedule_at = g.newest
  from (select team_id, max(updated_at) as newest from schedule_games group by team_id) g
 where g.team_id = r.id;
