-- Founding Announcer promo codes (Jed, Dec 7). Printed cards left in press
-- boxes carry a code like SC-2774. An announcer enters it on /join and the
-- account becomes a Founding Announcer: free forever, outside the "first 12"
-- places (0055). This file:
--   1. promo_codes: one row per printed card, with where and when it was left.
--   2. users.founding_announcer (free_forever is 0055's).
--   3. Guards, so the database itself keeps the rules, not only the app:
--      a code is redeemed once, only after it has a dropped_on date, and the two
--      benefit flags can only turn on for an account that holds a redeemed code.
--      (No security definer, as in 0006's notes: the app's role runs it all.)
--   4. The three analytics events, and the 40 first codes.
-- 0057 is held by the named boards branch; the number is skipped, not reused.

create table if not exists promo_codes (
  code text primary key check (code ~ '^SC-[0-9]{4}$'),
  venue text check (venue is null or char_length(venue) <= 200),
  dropped_on date,
  -- The account that used it. The code stays used (redeemed_at) if the account is deleted.
  redeemed_by uuid unique references users (id) on delete set null,
  redeemed_at timestamptz,
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now()
);

alter table users add column if not exists founding_announcer boolean not null default false;
alter table users add column if not exists free_forever boolean not null default false;

-- ---------------------------------------------------------------------------
-- Guards
-- ---------------------------------------------------------------------------

-- The app's role never adds or removes a code, and a code is redeemed once: only
-- while it has a dropped_on date and hasn't been used, and never undone.
create or replace function public.guard_promo_codes()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_app_role() then
    return coalesce(new, old);
  end if;
  if tg_op <> 'UPDATE' then
    raise exception 'promo codes can only be added or removed by the database owner';
  end if;
  if new.code is distinct from old.code or new.created_at is distinct from old.created_at then
    raise exception 'a promo code cannot be renamed';
  end if;
  if new.redeemed_by is distinct from old.redeemed_by or new.redeemed_at is distinct from old.redeemed_at then
    -- An account deleting itself (delete_my_account runs as the app's role): the foreign key lets go of the
    -- card, which stays used because redeemed_at stays.
    if old.redeemed_by is not null and new.redeemed_by is null and new.redeemed_at is not distinct from old.redeemed_at then
      return new;
    end if;
    if old.redeemed_at is not null then
      raise exception 'that promo code has already been used';
    end if;
    if old.dropped_on is null then
      raise exception 'that promo code has not been dropped yet';
    end if;
    if new.redeemed_by is null or new.redeemed_at is null then
      raise exception 'a promo code is redeemed by an account';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists promo_codes_guard on promo_codes;
create trigger promo_codes_guard
  before insert or update or delete on promo_codes
  for each row execute function public.guard_promo_codes();

-- 0055's guard, with one change: the app's role may turn founding_announcer and
-- free_forever on together for an account that holds a redeemed code, and nothing
-- else. Plan, passes and the Stripe id stay the owner's.
create or replace function public.guard_user_plan()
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
      if new.plan <> 'free' or new.game_passes <> 0 or new.free_forever or new.founding_announcer or new.stripe_customer_id is not null then
        raise exception 'plan fields can only be set by the database owner';
      end if;
    elsif new.plan is distinct from old.plan
       or new.game_passes is distinct from old.game_passes
       or new.stripe_customer_id is distinct from old.stripe_customer_id then
      raise exception 'plan fields can only be changed by the database owner';
    elsif new.free_forever is distinct from old.free_forever or new.founding_announcer is distinct from old.founding_announcer then
      if not (
        new.free_forever and new.founding_announcer
        and exists (select 1 from public.promo_codes p where p.redeemed_by = new.id and p.redeemed_at is not null)
      ) then
        raise exception 'plan fields can only be changed by the database owner';
      end if;
    end if;
  end if;
  -- An account already free forever (a card code) doesn't use one of the first places.
  if tg_op = 'UPDATE' and old.onboarded_at is null and new.onboarded_at is not null and not new.free_forever
     and nextval('public.free_forever_places') <= c_free_forever then
    new.free_forever := true;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Analytics: join_viewed and code_entered (a visitor may send them), code_redeemed.
-- NOT VALID, as since 0033; EVENT_NAMES in lib/analytics/events.ts lists the same names.
-- ---------------------------------------------------------------------------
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
    'partner_created_own_game',
    'join_viewed',
    'code_entered',
    'code_redeemed'
  )
) not valid;

alter table app_events drop constraint app_events_visitor_check;
alter table app_events add constraint app_events_visitor_check check (
  owner_id is not null or name in ('home_viewed', 'demo_tried', 'send_to_laptop_clicked', 'signup_started', 'join_viewed', 'code_entered')
) not valid;

-- ---------------------------------------------------------------------------
-- The first 40 cards, unused and not yet dropped. Safe to run twice.
-- ---------------------------------------------------------------------------
insert into promo_codes (code)
values
  ('SC-2774'), ('SC-8603'), ('SC-2303'), ('SC-1222'), ('SC-6283'), ('SC-7653'), ('SC-4006'), ('SC-7533'), ('SC-3950'), ('SC-6697'),
  ('SC-3933'), ('SC-5533'), ('SC-5732'), ('SC-2255'), ('SC-6597'), ('SC-5950'), ('SC-2095'), ('SC-5173'), ('SC-5178'), ('SC-7967'),
  ('SC-9289'), ('SC-4743'), ('SC-3564'), ('SC-6531'), ('SC-6670'), ('SC-4595'), ('SC-7521'), ('SC-8435'), ('SC-7249'), ('SC-3687'),
  ('SC-8670'), ('SC-7125'), ('SC-6163'), ('SC-3037'), ('SC-4136'), ('SC-2013'), ('SC-6328'), ('SC-8796'), ('SC-5229'), ('SC-9604')
on conflict (code) do nothing;
