-- Analytics, the two one-tap questions, and the plan fields (Dec 6; Jed
-- delegated the product calls for items 5 to 7, docs/BUILD_PROGRESS.md).
--
-- 1. app_events takes the spec's event names (SPEC, Usage Analytics), and the
--    four events of a visitor who isn't signed in yet (home_viewed,
--    demo_tried, send_to_laptop_clicked, signup_started) with no account: the
--    browser tab's random id (session_id) is all that ties them together. No
--    cookie and no third party (no Plausible). The name check goes back
--    NOT VALID, so old rows with the old dotted names stay.
-- 2. The old admin.metrics_* views read the old names, so they go; /admin reads
--    the table itself.
-- 3. feedback_answers: "What were you trying to do that was hard?" after a
--    game, and "What were you trying to upload?" after a failed upload. Both
--    optional, the announcer's own words, 280 characters at most.
-- 4. users gets the plan fields the spec asks for now (plan, game passes, free
--    forever, Stripe customer id). Nothing is charged yet. The app can never
--    change them (like is_admin); the first 12 accounts to finish sign-up are
--    marked free forever by the database itself.

-- ---------------------------------------------------------------------------
-- 1. app_events
-- ---------------------------------------------------------------------------
alter table app_events alter column owner_id drop not null;

alter table app_events drop constraint app_events_name_check;
alter table app_events add constraint app_events_name_check check (
  name in (
    'home_viewed',
    'demo_tried',
    'send_to_laptop_clicked',
    'signup_started',
    'signup_completed',
    'onboarding_screen_completed',
    'how_heard_answered',
    'roster_uploaded',
    'board_built',
    'board_edited',
    'game_created',
    'game_scheduled',
    'reminder_email_sent',
    'mic_prompt_result',
    'test_board_opened',
    'game_started',
    'tile_opened',
    'tile_closed_fast',
    'game_ended',
    'recap_viewed',
    'pronunciation_fixed',
    'board_printed',
    'partner_invited',
    'partner_joined',
    'second_game_started',
    'partner_created_own_game'
  )
) not valid;

-- Only the four visitor events may come without an account.
alter table app_events add constraint app_events_visitor_check check (
  owner_id is not null or name in ('home_viewed', 'demo_tried', 'send_to_laptop_clicked', 'signup_started')
) not valid;

drop index if exists app_events_signed_up_once_idx;
create unique index app_events_signup_once_idx on app_events (owner_id) where name = 'signup_completed';

-- The daily cap: 5,000 rows per account per UTC day, as before, and 50,000 a day
-- for every visitor without an account together, so the open door can't flood.
create or replace function public.app_events_daily_cap()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  -- TUNING: events one account may record in a UTC day. A busy real game sends a few hundred.
  c_max_per_day constant int := 5000;
  -- TUNING: events all signed-out visitors together may record in a UTC day.
  c_max_visitors_per_day constant int := 50000;
  v_count int;
begin
  new.received_at := now();
  if new.owner_id is null then
    select count(*) into v_count
    from (
      select 1 from public.app_events e
      where e.owner_id is null
        and e.received_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
      limit c_max_visitors_per_day
    ) s;
    if v_count >= c_max_visitors_per_day then
      raise exception 'app_events visitor cap reached' using errcode = 'P0001';
    end if;
    return new;
  end if;
  select count(*) into v_count
  from (
    select 1 from public.app_events e
    where e.owner_id = new.owner_id
      and e.received_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'
    limit c_max_per_day
  ) s;
  if v_count >= c_max_per_day then
    raise exception 'app_events daily cap reached' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create index app_events_visitor_received_idx on app_events (received_at) where owner_id is null;

-- ---------------------------------------------------------------------------
-- 2. The old metric views (they count the old names)
-- ---------------------------------------------------------------------------
drop view if exists admin.metrics_activation;
drop view if exists admin.metrics_prep;
drop view if exists admin.metrics_names;
drop view if exists admin.metrics_retention;
drop view if exists admin.metrics_feedback;

-- ---------------------------------------------------------------------------
-- 3. The two one-tap questions
-- ---------------------------------------------------------------------------
create table feedback_answers (
  id bigint generated always as identity primary key,
  owner_id uuid not null references users (id) on delete cascade,
  question text not null check (question in ('hard', 'upload')),
  -- The game a "hard" answer is about; none for an upload.
  game_id uuid,
  answer text not null check (char_length(btrim(answer)) between 1 and 280),
  created_at timestamptz not null default now(),
  -- An answer can only name a game the same account called.
  foreign key (game_id, owner_id) references called_games (id, owner_id) on delete cascade
);

create index feedback_answers_created_idx on feedback_answers (created_at desc);
create index feedback_answers_owner_idx on feedback_answers (owner_id);

-- ---------------------------------------------------------------------------
-- 4. Plan fields (SPEC, Free vs. Pay-Per-Game vs. Pro: nothing is charged in v1)
-- ---------------------------------------------------------------------------
alter table users
  add column plan text not null default 'free' constraint users_plan_check check (plan in ('free', 'pro')),
  add column game_passes int not null default 0 constraint users_game_passes_check check (game_passes between 0 and 10000),
  add column free_forever boolean not null default false,
  add column stripe_customer_id text constraint users_stripe_customer_check check (
    stripe_customer_id is null or stripe_customer_id ~ '^cus_[A-Za-z0-9]{1,60}$'
  );

-- "The app's role" means a member of app_rw that isn't a superuser: Postgres
-- counts a superuser (Railway's postgres, the owner) as a member of every role,
-- so the old check in guard_user_admin (0001) refused the owner too, and no one
-- could be made an admin. Both guards use this from now on.
create function public.is_app_role()
returns boolean
language sql
stable
set search_path = ''
as $$
  select pg_has_role(current_user, 'app_rw', 'member')
     and not coalesce((select r.rolsuper from pg_catalog.pg_roles r where r.rolname = current_user), false);
$$;

create or replace function public.guard_user_admin()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.is_app_role()
     and new.is_admin is distinct from (case when tg_op = 'INSERT' then false else old.is_admin end) then
    raise exception 'is_admin can only be changed by the database owner';
  end if;
  return new;
end;
$$;

-- The app's role never changes a plan field (payments will, through the database
-- owner's webhook code). The one exception is the database's own: the first 12
-- accounts to finish sign-up's first screen (onboarded_at) are free forever
-- (SPEC: "free forever to the first 12 users"). The sequence hands out each
-- place once: a deleted account doesn't free its place, and two sign-ups at the
-- same moment can't both take the twelfth.
create sequence public.free_forever_places;

create function public.guard_user_plan()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  -- TUNING: how many accounts are free forever.
  c_free_forever constant int := 12;
begin
  if public.is_app_role() then
    if tg_op = 'INSERT' then
      if new.plan <> 'free' or new.game_passes <> 0 or new.free_forever or new.stripe_customer_id is not null then
        raise exception 'plan fields can only be set by the database owner';
      end if;
    elsif new.plan is distinct from old.plan
       or new.game_passes is distinct from old.game_passes
       or new.free_forever is distinct from old.free_forever
       or new.stripe_customer_id is distinct from old.stripe_customer_id then
      raise exception 'plan fields can only be changed by the database owner';
    end if;
  end if;
  if tg_op = 'UPDATE' and old.onboarded_at is null and new.onboarded_at is not null and not new.free_forever
     and nextval('public.free_forever_places') <= c_free_forever then
    new.free_forever := true;
  end if;
  return new;
end;
$$;

create trigger users_guard_plan
  before insert or update on users
  for each row execute function public.guard_user_plan();
