-- The booth-partner invite (Dec 6, Jed; SPEC, Booth Partner Invite). Built on
-- 0031's tables, which the rebuilt app never used until now.
--
-- - One link per game, no code (the spec: "a link they can text or email").
--   The link's token is an HMAC of the game and its link_version
--   (lib/server/booth/link.ts), so the Invite page can show it again on any
--   laptop without storing it; token_hash keeps its SHA-256 for the lookup.
--   "Make a new link" moves link_version on, and the old link stops working.
-- - A partner's Start no longer touches the host's game (Jed: opening your
--   board doesn't start your game). booth_start is replaced.
-- - When the host ends, the link stays but says the game is over (0031
--   deleted it). A partner who opened their board keeps it as a
--   completed game (ended here), and one who never did loses their draft, as
--   before. A host deleting the game does the same.
-- - booth_remove (the host's Remove) and booth_leave (the partner's Leave
--   game), owner first like every function here. booth_join is replaced so a
--   partner back after Leave game reopens the board they called.
-- - A scheduled game nobody started is over for the booth 12 hours after its
--   start time (booth_passed), as a started one is after 12 hours.
-- - booth_invite_emails: one row per "Email it" sent, for the limit of 10 an
--   hour per account. A time and an account, never the address.
--
-- PRIVACY: still nothing here says who was spotted, and no address is kept.

alter table booth_invites alter column code drop not null;
alter table booth_invites add column link_version int not null default 1 check (link_version >= 1);
-- When the host first copied or emailed the link: Home's "Invite a booth
-- partner" is done then (or once someone joins), not when the page was opened.
alter table booth_invites add column shared_at timestamptz;

create table booth_invite_emails (
  owner_id uuid not null references users (id) on delete cascade,
  sent_at timestamptz not null default now()
);
create index booth_invite_emails_owner_idx on booth_invite_emails (owner_id, sent_at);

-- The partner's 90-minute email reads memberships by host game (the primary
-- key covers it) and the host's start (called_games_starts_at_idx, 0053).

-- ---------------------------------------------------------------------------
-- A scheduled game nobody started is over for the booth 12 hours after its
-- start time, as a started one is 12 hours after it started (the daily stop):
-- the link stops working and partners lose the host's teams.
-- ---------------------------------------------------------------------------

create function public.booth_passed(p_status text, p_starts_at timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_status = 'draft' and p_starts_at is not null and p_starts_at < now() - interval '12 hours';
$$;

-- ---------------------------------------------------------------------------
-- Joining (0031, 0034), with two changes: a game past booth_passed is over,
-- and a partner back after Leave game gets the board they called before
-- again, not a second copy of the same game.
-- ---------------------------------------------------------------------------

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
  -- One join at a time per game, so two partners can never take the last seat together.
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
  if v_host.status = 'ended' or public.booth_passed(v_host.status, v_host.starts_at) then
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

  -- Back after Leave game: the board they opened before (ended by the leave) is live again.
  if v_member.guest_game_id is not null then
    update public.called_games g set status = 'live', ended_at = null
     where g.id = v_member.guest_game_id and g.owner_id = p_guest and g.booth_guest and g.status = 'ended'
    returning g.id into v_row;
  end if;
  -- Otherwise the partner's own row: a draft dated as the host's game, theirs
  -- to open, end and delete. It never points at the host's rosters.
  if v_row is null then
    insert into public.called_games (owner_id, status, started_at, game_date, sport, booth_guest, share_log)
    values (
      p_guest, 'draft', null,
      coalesce(v_host.game_date, (v_host.started_at at time zone 'UTC')::date, current_date),
      v_host.sport, true, false
    )
    returning id into v_row;
  end if;

  insert into public.booth_members (host_game_id, host_id, guest_id, guest_game_id, slot, method, state, joined_at, ended_at)
  values (p_game, v_host.owner_id, p_guest, v_row, v_slot, p_method, 'active', now(), null)
  on conflict (host_game_id, guest_id) do update
    set guest_game_id = excluded.guest_game_id, slot = excluded.slot, method = excluded.method,
        state = 'active', joined_at = now(), ended_at = null;

  return query select 'ok'::text, v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- A partner opens their board: their own row turns live with the host's
-- schools. The host's row is never touched. Answers ok, missing (not an
-- active member, or the host's game is over or gone) or teams (a team is
-- missing).
-- ---------------------------------------------------------------------------

drop function public.booth_start(uuid, uuid);

create function public.booth_start(p_guest uuid, p_game uuid)
returns table (status text, guest_game_id uuid)
language plpgsql
set search_path = ''
as $$
declare
  v_member public.booth_members%rowtype;
  v_host public.called_games%rowtype;
  v_home text;
  v_away text;
begin
  select * into v_member from public.booth_members m
   where m.host_game_id = p_game and m.guest_id = p_guest and m.state = 'active' and m.guest_game_id is not null;
  if not found then
    return query select 'missing'::text, null::uuid;
    return;
  end if;
  select * into v_host from public.called_games g where g.id = p_game and not g.booth_guest;
  if not found or v_host.status not in ('draft', 'live') or public.booth_passed(v_host.status, v_host.starts_at) then
    return query select 'missing'::text, null::uuid;
    return;
  end if;

  -- The full team names, as the partner's Games row shows them.
  select concat_ws(' ', r.school, r.mascot) into v_home from public.rosters r where r.id = v_host.home_roster_id and r.owner_id = v_host.owner_id;
  select concat_ws(' ', r.school, r.mascot) into v_away from public.rosters r where r.id = v_host.away_roster_id and r.owner_id = v_host.owner_id;
  if v_home is null or v_away is null then
    return query select 'teams'::text, null::uuid;
    return;
  end if;

  -- Already live (a reload, a second tab) is the same game.
  update public.called_games g
     set status = 'live', started_at = now(), home_school = v_home, away_school = v_away,
         sport = v_host.sport, neutral_site = v_host.neutral_site, game_date = coalesce(v_host.game_date, g.game_date)
   where g.id = v_member.guest_game_id and g.owner_id = p_guest and g.status = 'draft';

  return query select 'ok'::text, v_member.guest_game_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- A partner's own row when their place in the booth ends: a board they
-- opened becomes a completed game, one they never opened goes.
-- ---------------------------------------------------------------------------

create function public.booth_close_guest_row(p_row uuid)
returns void
language sql
set search_path = ''
as $$
  delete from public.called_games g where g.id = p_row and g.booth_guest and g.status = 'draft';
  update public.called_games g set status = 'ended', ended_at = now()
   where g.id = p_row and g.booth_guest and g.status = 'live';
$$;

-- The host's Remove. True when the partner was in the game. A removed partner can't join again.
create function public.booth_remove(p_host uuid, p_game uuid, p_guest uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_row uuid;
begin
  update public.booth_members m set state = 'removed', ended_at = now()
   where m.host_game_id = p_game and m.host_id = p_host and m.guest_id = p_guest and m.state = 'active'
  returning m.guest_game_id into v_row;
  if not found then
    return false;
  end if;
  if v_row is not null then
    perform public.booth_close_guest_row(v_row);
  end if;
  return true;
end;
$$;

-- The partner's Leave game. True when they were in the game. They may join again while it's on.
create function public.booth_leave(p_guest uuid, p_game uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_row uuid;
begin
  update public.booth_members m set state = 'left', ended_at = now()
   where m.host_game_id = p_game and m.guest_id = p_guest and m.state = 'active'
  returning m.guest_game_id into v_row;
  if not found then
    return false;
  end if;
  if v_row is not null then
    perform public.booth_close_guest_row(v_row);
  end if;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- The host's game ended or was deleted.
-- ---------------------------------------------------------------------------

create or replace function public.booth_game_ended()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_row uuid;
begin
  -- Every partner's place in the booth is over. The invite row stays (a hash
  -- and a version), so the link can say "This game is over" rather than
  -- "doesn't work"; joining an ended game is refused (booth_join: over).
  for v_row in select m.guest_game_id from public.booth_members m where m.host_game_id = new.id and m.guest_game_id is not null loop
    perform public.booth_close_guest_row(v_row);
  end loop;
  update public.booth_members set ended_at = coalesce(ended_at, now()) where host_game_id = new.id;
  return new;
end;
$$;

create or replace function public.booth_game_deleted()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_row uuid;
begin
  if old.booth_guest then
    -- A partner deleting their own row leaves the booth; they may join again.
    -- Not when the row goes with their whole account (0031 says why).
    update public.booth_members m set state = 'left', ended_at = now()
     where m.guest_game_id = old.id and m.state = 'active'
       and exists (select 1 from public.users u where u.id = m.guest_id);
  else
    -- A host deleting the game: partners' boards end as their game ends would.
    for v_row in select m.guest_game_id from public.booth_members m where m.host_game_id = old.id and m.guest_game_id is not null loop
      perform public.booth_close_guest_row(v_row);
    end loop;
  end if;
  return old;
end;
$$;

-- The daily stop (lib/server/housekeeping.ts): a host's booth game nobody
-- ended ends 12 hours after it started, as before (the trigger above closes
-- partners' rows). A partner's copy of a scheduled game that never started
-- goes once booth_passed says the booth is over: that game was never called.
-- A partner who opened their board days early keeps it open until then.
create or replace function public.end_stale_booth_games()
returns void
language sql
set search_path = ''
as $$
  update public.called_games g
     set status = 'ended', ended_at = now()
   where g.status = 'live' and not g.booth_guest
     and g.started_at < now() - interval '12 hours'
     and exists (select 1 from public.booth_members m where m.host_game_id = g.id);
  delete from public.called_games g
   where g.booth_guest and g.status in ('draft', 'live')
     and exists (
       select 1 from public.booth_members m join public.called_games h on h.id = m.host_game_id
        where m.guest_game_id = g.id and public.booth_passed(h.status, h.starts_at)
     );
  delete from public.booth_invite_emails where sent_at < now() - interval '1 day';
$$;
