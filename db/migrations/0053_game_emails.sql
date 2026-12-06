-- Game-day emails (Dec 6, 2026; SPEC, Emails; Jed's answers in
-- docs/BUILD_PROGRESS.md). A scheduled job asks the app every 10 minutes to
-- send what's due: the day before (9 AM), about 90 minutes before the day's
-- first game, the recap the next morning (8 AM), and between seasons a tip a
-- month at most and a "season starts in two weeks" email.
--
-- - users.tips_emails: "Tips and season news" in Profile, Notifications, on
--   by default (Jed, Dec 6), beside reminder_emails and recap_emails (0049).
-- - called_games.scheduled_at: when the game's start time was last set. A
--   game scheduled after its day-before email would have gone gets none, and
--   one scheduled inside 90 minutes gets neither reminder (Jed, Dec 6).
--   created_at (0048) can't say: a draft saved last week and given a start
--   time today was scheduled today. A trigger keeps it, so every path that
--   sets starts_at counts. Games already scheduled take their created_at.
-- - email_sends: one row per email the job has sent or is sending, by owner,
--   kind and key (the game's local date, the tip's number, the season), so
--   no email is ever sent twice. It's written before the email is sent.
--
-- PRIVACY. email_sends holds no address, name, subject or word of an email:
-- an owner, a kind, a date or a number, and whether it went. Logs carry codes
-- and counts only (TECH_RULES 4).

alter table users add column tips_emails boolean not null default true;

alter table called_games add column scheduled_at timestamptz;
update called_games set scheduled_at = created_at where starts_at is not null;

create function public.called_games_scheduled_at() returns trigger
language plpgsql
as $$
begin
  if new.starts_at is null then
    new.scheduled_at := null;
  elsif tg_op = 'INSERT' or new.starts_at is distinct from old.starts_at then
    new.scheduled_at := now();
  end if;
  return new;
end;
$$;

create trigger called_games_scheduled_at
  before insert or update of starts_at on called_games
  for each row execute function public.called_games_scheduled_at();

-- The job reads games by start time, across accounts.
create index called_games_starts_at_idx on called_games (starts_at) where starts_at is not null and not booth_guest;

create table email_sends (
  owner_id uuid not null references users (id) on delete cascade,
  kind text not null check (kind in ('day_before', 'pre_game', 'recap', 'tip', 'season')),
  -- "2026-12-11" (the games' local date), "3" (the tip's number) or "basketball-2027".
  key text not null check (char_length(key) between 1 and 40),
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed')),
  -- TUNING: a refused email is tried again, three times in all.
  attempts smallint not null default 1 check (attempts between 1 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, kind, key)
);
