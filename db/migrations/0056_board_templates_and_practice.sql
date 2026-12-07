-- Your own board, and onboarding's practice step (Dec 6; Jed's answers in
-- docs/BUILD_PROGRESS.md).
--
-- 1. board_templates: the board learned from an announcer's old board (SPEC,
--    Upload your own template; Jed: "one each, free"). One row per account
--    (the owner is the key), replaced by a new upload. `spec` is the small
--    description lib/live/template.ts reads: which stats, how many across,
--    the order, the notes boxes and the look. Never colors (Jed: "StatCast
--    should use team colors no matter what"), never the file, never a name:
--    the photo or PDF is read in memory and deleted (TECH_RULES 3).
-- 2. users.practice_at: when onboarding's practice step (say three names on
--    the made-up board) was done or skipped. It comes before the roster
--    screen. Accounts that already made their first roster count as done, so
--    nobody using StatCast is sent back to it.

-- ---------------------------------------------------------------------------
-- 1. board_templates
-- ---------------------------------------------------------------------------
create table board_templates (
  owner_id uuid primary key references users (id) on delete cascade,
  sport text not null check (sport ~ '^[a-z_]{2,24}$'),
  spec jsonb not null check (jsonb_typeof(spec) = 'object' and octet_length(spec::text) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. users.practice_at
-- ---------------------------------------------------------------------------
alter table users add column practice_at timestamptz;
update users set practice_at = first_roster_at where first_roster_at is not null;
