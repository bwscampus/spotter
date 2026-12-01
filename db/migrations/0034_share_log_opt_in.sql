-- The scrubbed game log becomes opt-in (Jed, Nov 30, 2026; docs/SPEC.md
-- section 11; build phase 3).
--
-- Until now a game shared a scrubbed copy of its log when it ended unless the
-- announcer turned that off. The new website promises the opposite: nothing
-- is shared unless the announcer turns it on. Three things change here, and
-- the app's own defaults change in the same pull request:
--
-- 1. A new game's share_log defaults to false.
-- 2. Every game still being set up (a draft) is set to false. Nobody chose
--    "on" for those: it was only the default. A game being called right now
--    keeps the choice it started with, which lives in the announcer's browser.
-- 3. booth_join() made a guest's game with share_log true. It is replaced
--    with the same function, word for word, with false there instead.
--
-- Nothing is dropped, and v1 still runs: it writes share_log itself.

alter table called_games alter column share_log set default false;

update called_games set share_log = false where status = 'draft' and share_log;

create or replace function public.booth_join(p_guest uuid, p_game uuid, p_method text)
returns table (status text, guest_game_id uuid)
language plpgsql
set search_path = ''
as $$
declare
  v_host public.called_games%rowtype;
  v_member public.booth_members%rowtype;
  v_slot smallint;
  v_row uuid;
begin
  if p_guest is null or p_game is null then
    return query select 'missing'::text, null::uuid;
    return;
  end if;
  -- One join at a time per game, so two guests can never take the last slot together.
  perform pg_advisory_xact_lock(hashtextextended('booth:' || p_game::text, 0));

  select * into v_host from public.called_games g where g.id = p_game and not g.booth_guest;
  if not found then
    return query select 'missing'::text, null::uuid;
    return;
  end if;
  if v_host.owner_id = p_guest then
    return query select 'own_game'::text, null::uuid;
    return;
  end if;
  if v_host.status = 'ended' then
    return query select 'over'::text, null::uuid;
    return;
  end if;

  select * into v_member from public.booth_members m where m.host_game_id = p_game and m.guest_id = p_guest;
  if found then
    if v_member.state = 'removed' then
      return query select 'removed'::text, null::uuid;
      return;
    end if;
    if v_member.state = 'active' and v_member.guest_game_id is not null then
      return query select 'ok'::text, v_member.guest_game_id;
      return;
    end if;
  end if;

  select s.slot into v_slot
    from (values (1::smallint), (2::smallint)) as s (slot)
   where not exists (
     select 1 from public.booth_members m where m.host_game_id = p_game and m.state = 'active' and m.slot = s.slot
   )
   order by s.slot
   limit 1;
  if v_slot is null then
    return query select 'full'::text, null::uuid;
    return;
  end if;

  -- The guest's own row: a draft dated as the host's game, his to start, end,
  -- rate and delete. It never points at the host's rosters.
  insert into public.called_games (owner_id, status, started_at, game_date, sport, booth_guest, share_log)
  values (
    p_guest, 'draft', null,
    coalesce(v_host.game_date, (v_host.started_at at time zone 'UTC')::date, current_date),
    -- share_log false (0034): a guest's log is shared only if he turns it on.
    v_host.sport, true, false
  )
  returning id into v_row;

  insert into public.booth_members (host_game_id, host_id, guest_id, guest_game_id, slot, method, state, joined_at, ended_at)
  values (p_game, v_host.owner_id, p_guest, v_row, v_slot, p_method, 'active', now(), null)
  on conflict (host_game_id, guest_id) do update
    set guest_game_id = excluded.guest_game_id, slot = excluded.slot, method = excluded.method,
        state = 'active', joined_at = now(), ended_at = null;

  return query select 'ok'::text, v_row;
end;
$$;
