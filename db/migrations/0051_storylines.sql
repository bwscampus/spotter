-- Storylines (build phase 5, Dec 4, 2026). The live screen's left column
-- shows storylines worked out in code from what was uploaded (Jed, Dec 4:
-- leaders, streaks, meetings and shared opponents, form, highs, milestones),
-- and the announcer picks and orders them on Create Game.
--
-- - roster_players.career_lines: a player's career totals, as the upload's
--   stat lines ("PTS 988, REB 301"), for milestones in reach.
-- - roster_players.game_lines: a player's game-by-game lines,
--   [{date: "YYYY-MM-DD" or "", opponent, line}], for season highs.
-- - rosters.storylines_at: when the team's own storylines (0050) last
--   changed, by an upload or on the team's page, for a storyline's "From"
--   line. Nothing records which file a row came from, and file names are
--   never kept.
-- - called_games.storyline_setup: the announcer's choices for the game,
--   {order, pinned, hidden, edits, added}; {} until they make one, which
--   means the list as worked out with its top 5 pinned.
--
-- save_roster is the 0038 version with the two player columns added. A
-- client that sends them saves them; one that doesn't (the team page's
-- edits, v1) keeps each player's old ones by identity, as heard_as and facts.
--
-- PRIVACY: career and game lines are numbers from the person's own uploads;
-- the setup holds their own wording. Neither is logged.

-- TUNING: the caps. Bigger than any real file: a 40-game log, a four-year
-- career in a dozen tables.
alter table roster_players
  add column career_lines text[] not null default '{}'
    check (cardinality(career_lines) <= 12 and char_length(array_to_string(career_lines, '')) <= 2400),
  add column game_lines jsonb not null default '[]'
    check (jsonb_typeof(game_lines) = 'array' and jsonb_array_length(game_lines) <= 60 and char_length(game_lines::text) <= 16000);

alter table rosters add column storylines_at timestamptz;

-- Teams whose storylines came before this: dated by their last stats or
-- roster upload, the closest there is.
update rosters set storylines_at = coalesce(stats_at, roster_at, updated_at) where cardinality(storylines) > 0;

alter table called_games
  add column storyline_setup jsonb not null default '{}'
    check (jsonb_typeof(storyline_setup) = 'object' and char_length(storyline_setup::text) <= 24000);

-- p_owner: the signed-in user's id, from the session. Every lookup is scoped
-- by it.
create or replace function public.save_roster(p_owner uuid, p_roster jsonb, p_players jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  -- TUNING: the caps. M4 in V3's docs/PRE_LAUNCH_AUDIT.md.
  c_max_players constant int := 300;
  c_max_name_chars constant int := 80;
  c_max_rosters constant int := 60;
  c_max_heard_as constant int := 8;
  c_max_heard_as_chars constant int := 40;
  c_max_facts constant int := 5;
  c_max_fact_chars constant int := 80;

  v_owner uuid := p_owner;
  v_id uuid := nullif(btrim(p_roster ->> 'id'), '')::uuid;
  v_school text := nullif(btrim(p_roster ->> 'school'), '');
  v_mascot text := nullif(btrim(p_roster ->> 'mascot'), '');
  v_sport text := lower(nullif(btrim(p_roster ->> 'sport'), ''));
  v_gender text := lower(nullif(btrim(p_roster ->> 'gender'), ''));
  v_level text := lower(nullif(btrim(p_roster ->> 'level'), ''));
  v_season text := nullif(btrim(p_roster ->> 'season'), '');
  v_has_color boolean := p_roster ? 'primary_color';
  v_color text := lower(nullif(btrim(p_roster ->> 'primary_color'), ''));
  v_players jsonb := coalesce(p_players, '[]'::jsonb);
  v_old_heard_as jsonb;
  v_old_facts jsonb;
  v_old_career jsonb;
  v_old_games jsonb;
  v_roster_key text;
  v_roster_id uuid;
begin
  if v_owner is null then
    raise exception 'Sign in to save a roster.';
  end if;
  if v_school is null then
    raise exception 'Add the school name before saving.';
  end if;
  if v_sport is null then
    raise exception 'Pick a sport before saving.';
  end if;

  if jsonb_typeof(v_players) <> 'array' then
    raise exception 'The players did not arrive as a list. Reload the page and save again.';
  end if;
  if jsonb_array_length(v_players) > c_max_players then
    raise exception 'A roster can have at most % players. This one has %.', c_max_players, jsonb_array_length(v_players);
  end if;
  if char_length(v_school) > c_max_name_chars or char_length(coalesce(v_mascot, '')) > c_max_name_chars then
    raise exception 'Keep the school and the mascot to % characters or fewer.', c_max_name_chars;
  end if;
  if exists (
    select 1
    from jsonb_array_elements(v_players) as rows (entry)
    where char_length(coalesce(entry ->> 'first_name', '')) > c_max_name_chars
       or char_length(coalesce(entry ->> 'last_name', '')) > c_max_name_chars
  ) then
    raise exception 'Keep each player''s first and last name to % characters or fewer.', c_max_name_chars;
  end if;
  if exists (
    select 1
    from jsonb_array_elements(v_players) as rows (entry)
    where entry ? 'heard_as'
      -- A case, because "or" does not promise to stop before
      -- jsonb_array_length meets something that is not a list.
      and case
        when jsonb_typeof(entry -> 'heard_as') = 'null' then false
        when jsonb_typeof(entry -> 'heard_as') <> 'array' then true
        when jsonb_array_length(entry -> 'heard_as') > c_max_heard_as then true
        else exists (
          select 1
          from jsonb_array_elements(entry -> 'heard_as') as forms (form)
          where case
            when jsonb_typeof(form) <> 'string' then true
            else char_length(form #>> '{}') > c_max_heard_as_chars
          end
        )
      end
  ) then
    raise exception 'Each player can have at most % heard-as forms, each % characters or fewer.', c_max_heard_as, c_max_heard_as_chars;
  end if;
  if exists (
    select 1
    from jsonb_array_elements(v_players) as rows (entry)
    where jsonb_typeof(entry -> 'storyline') = 'string'
      and char_length(btrim(entry ->> 'storyline')) > c_max_fact_chars
  ) then
    raise exception 'Keep each fact to % characters or fewer.', c_max_fact_chars;
  end if;
  if exists (
    select 1
    from jsonb_array_elements(v_players) as rows (entry)
    where entry ? 'facts'
      and case
        when jsonb_typeof(entry -> 'facts') = 'null' then false
        when jsonb_typeof(entry -> 'facts') <> 'array' then true
        else exists (
          select 1
          from jsonb_array_elements(entry -> 'facts') as facts (fact)
          where case
            when jsonb_typeof(fact) <> 'string' then true
            else char_length(btrim(fact #>> '{}')) > c_max_fact_chars
          end
        )
      end
  ) then
    raise exception 'Keep each fact to % characters or fewer.', c_max_fact_chars;
  end if;
  if exists (
    select 1
    from jsonb_array_elements(v_players) as rows (entry)
    where jsonb_typeof(entry -> 'facts') = 'array'
      and (
        select count(*)
        from jsonb_array_elements_text(entry -> 'facts') as facts (fact)
        where btrim(fact) <> ''
      ) > c_max_facts
  ) then
    raise exception 'Each player can have at most % facts.', c_max_facts;
  end if;
  -- The same shape the column's check takes, said in words rather than as a
  -- constraint violation.
  if v_has_color and v_color is not null and v_color !~ '^#[0-9a-f]{6}$' then
    raise exception 'The team colour must look like #1a2b3c.';
  end if;

  v_roster_key := lower(
    v_school || '|' || v_sport || '|' ||
    coalesce(v_gender, '') || '|' || coalesce(v_level, '') || '|' || coalesce(v_season, '')
  );

  if v_id is not null then
    if exists (select 1 from public.rosters where owner_id = v_owner and roster_key = v_roster_key and id <> v_id) then
      raise exception 'You already have a team with this school, sport, gender, level and season. Open that team instead, or change one of them.';
    end if;

    update public.rosters
       set school = v_school,
           mascot = v_mascot,
           sport = v_sport,
           gender = v_gender,
           level = v_level,
           season = v_season,
           roster_key = v_roster_key,
           primary_color = case when v_has_color then v_color else primary_color end,
           updated_at = now()
     where id = v_id and owner_id = v_owner
    returning id into v_roster_id;

    if v_roster_id is null then
      raise exception 'That team no longer exists.';
    end if;
  else
    -- One save at a time per account, so two tabs cannot both make the 61st team.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('save_roster:' || v_owner::text));
    if not exists (select 1 from public.rosters where owner_id = v_owner and roster_key = v_roster_key)
       and (select count(*) from public.rosters where owner_id = v_owner) >= c_max_rosters then
      raise exception 'You have % teams saved, the most Spotter keeps. Delete one you no longer call before adding another.', c_max_rosters;
    end if;

    insert into public.rosters as saved (owner_id, school, mascot, sport, gender, level, season, roster_key, primary_color)
    values (
      v_owner, v_school, v_mascot, v_sport, v_gender, v_level, v_season, v_roster_key,
      case when v_has_color then v_color else null end
    )
    on conflict (owner_id, roster_key) do update
      set school = excluded.school,
          mascot = excluded.mascot,
          sport = excluded.sport,
          gender = excluded.gender,
          level = excluded.level,
          season = excluded.season,
          primary_color = case when v_has_color then excluded.primary_color else saved.primary_color end,
          updated_at = now()
    returning id into v_roster_id;
  end if;

  -- Heard-as forms and facts the players already have, by identity, for
  -- entries that do not say their own (an older client). Taken before the
  -- delete below. v_roster_id is the owner's (checked or inserted above).
  select coalesce(jsonb_object_agg(identity, forms), '{}'::jsonb)
    into v_old_heard_as
  from (
    select distinct on (public.roster_player_identity(last_name, jersey))
           public.roster_player_identity(last_name, jersey) as identity,
           to_jsonb(heard_as) as forms
    from public.roster_players
    where roster_id = v_roster_id and owner_id = v_owner and heard_as <> '{}'::text[]
    order by public.roster_player_identity(last_name, jersey), sort_order
  ) as old;

  select coalesce(jsonb_object_agg(identity, lines), '{}'::jsonb)
    into v_old_facts
  from (
    select distinct on (public.roster_player_identity(last_name, jersey))
           public.roster_player_identity(last_name, jersey) as identity,
           to_jsonb(facts) as lines
    from public.roster_players
    where roster_id = v_roster_id and owner_id = v_owner and facts <> '{}'::text[]
    order by public.roster_player_identity(last_name, jersey), sort_order
  ) as old;

  -- Career and game-by-game lines (0051), kept the same way for a client
  -- that doesn't send them (the team page's edits, v1).
  select coalesce(jsonb_object_agg(identity, lines), '{}'::jsonb)
    into v_old_career
  from (
    select distinct on (public.roster_player_identity(last_name, jersey))
           public.roster_player_identity(last_name, jersey) as identity,
           to_jsonb(career_lines) as lines
    from public.roster_players
    where roster_id = v_roster_id and owner_id = v_owner and career_lines <> '{}'::text[]
    order by public.roster_player_identity(last_name, jersey), sort_order
  ) as old;

  select coalesce(jsonb_object_agg(identity, lines), '{}'::jsonb)
    into v_old_games
  from (
    select distinct on (public.roster_player_identity(last_name, jersey))
           public.roster_player_identity(last_name, jersey) as identity,
           game_lines as lines
    from public.roster_players
    where roster_id = v_roster_id and owner_id = v_owner and game_lines <> '[]'::jsonb
    order by public.roster_player_identity(last_name, jersey), sort_order
  ) as old;

  delete from public.roster_players where roster_id = v_roster_id and owner_id = v_owner;

  insert into public.roster_players (
    roster_id, owner_id, sort_order, jersey, first_name, last_name,
    position, grade, height, weight, pronunciations, spoken_forms, spot_mode,
    season_stats, season_lines, stats_as_of, heard_as, facts, storyline, starter,
    career_lines, game_lines
  )
  select
    v_roster_id,
    v_owner,
    (ordinality - 1)::int,
    nullif(btrim(entry ->> 'jersey'), ''),
    nullif(btrim(entry ->> 'first_name'), ''),
    btrim(entry ->> 'last_name'),
    nullif(btrim(entry ->> 'position'), ''),
    nullif(btrim(entry ->> 'grade'), ''),
    nullif(btrim(entry ->> 'height'), ''),
    nullif(btrim(entry ->> 'weight'), ''),
    case
      when jsonb_typeof(entry -> 'pronunciations') = 'array'
        then array(select jsonb_array_elements_text(entry -> 'pronunciations'))
      else '{}'::text[]
    end,
    case
      when jsonb_typeof(entry -> 'spoken_forms') = 'array'
        then array(select jsonb_array_elements_text(entry -> 'spoken_forms'))
      else '{}'::text[]
    end,
    -- An unknown value fails the check constraint, and with it the whole save.
    coalesce(lower(nullif(btrim(entry ->> 'spot_mode'), '')), 'normal'),
    public.clean_season_stats(entry -> 'season_stats'),
    case
      when jsonb_typeof(entry -> 'season_lines') = 'array'
        then array(select jsonb_array_elements_text(entry -> 'season_lines'))
      else '{}'::text[]
    end,
    nullif(btrim(entry ->> 'stats_as_of'), '')::date,
    case
      when jsonb_typeof(entry -> 'heard_as') = 'null'
        then '{}'::text[]
      when entry ? 'heard_as'
        then array(
          select btrim(form)
          from jsonb_array_elements_text(entry -> 'heard_as') as forms (form)
          where btrim(form) <> ''
        )
      when v_old_heard_as ? public.roster_player_identity(btrim(entry ->> 'last_name'), nullif(btrim(entry ->> 'jersey'), ''))
        then array(
          select jsonb_array_elements_text(
            v_old_heard_as -> public.roster_player_identity(btrim(entry ->> 'last_name'), nullif(btrim(entry ->> 'jersey'), ''))
          )
        )
      else '{}'::text[]
    end,
    player.facts,
    coalesce(player.facts[1], ''),
    -- Ticked on the upload's review (0038). A client that doesn't send it saves "not a starter".
    case when jsonb_typeof(entry -> 'starter') = 'boolean' then (entry ->> 'starter')::boolean else false end,
    -- Sent: saved as sent (null or not a list clears them). Not sent: kept.
    case
      when jsonb_typeof(entry -> 'career_lines') = 'array'
        then array(select jsonb_array_elements_text(entry -> 'career_lines'))
      when entry ? 'career_lines'
        then '{}'::text[]
      when v_old_career ? public.roster_player_identity(btrim(entry ->> 'last_name'), nullif(btrim(entry ->> 'jersey'), ''))
        then array(
          select jsonb_array_elements_text(
            v_old_career -> public.roster_player_identity(btrim(entry ->> 'last_name'), nullif(btrim(entry ->> 'jersey'), ''))
          )
        )
      else '{}'::text[]
    end,
    case
      when jsonb_typeof(entry -> 'game_lines') = 'array'
        then entry -> 'game_lines'
      when entry ? 'game_lines'
        then '[]'::jsonb
      else coalesce(
        v_old_games -> public.roster_player_identity(btrim(entry ->> 'last_name'), nullif(btrim(entry ->> 'jersey'), '')),
        '[]'::jsonb
      )
    end
  from jsonb_array_elements(v_players) with ordinality as rows (entry, ordinality)
  cross join lateral (
    select case
      when jsonb_typeof(entry -> 'facts') = 'array'
        then array(
          select btrim(fact)
          from jsonb_array_elements_text(entry -> 'facts') with ordinality as facts (fact, n)
          where btrim(fact) <> ''
          order by n
        )
      when entry ? 'facts'
        -- Sent as null (or anything that is not a list): cleared.
        then '{}'::text[]
      -- A client from before facts: its storyline is the one fact.
      when jsonb_typeof(entry -> 'storyline') = 'string'
        then case when btrim(entry ->> 'storyline') = '' then '{}'::text[] else array[btrim(entry ->> 'storyline')] end
      when entry ? 'storyline'
        then '{}'::text[]
      when v_old_facts ? public.roster_player_identity(btrim(entry ->> 'last_name'), nullif(btrim(entry ->> 'jersey'), ''))
        then array(
          select jsonb_array_elements_text(
            v_old_facts -> public.roster_player_identity(btrim(entry ->> 'last_name'), nullif(btrim(entry ->> 'jersey'), ''))
          )
        )
      else '{}'::text[]
    end as facts
  ) as player
  where nullif(btrim(entry ->> 'last_name'), '') is not null;

  return v_roster_id;
end;
$$;
