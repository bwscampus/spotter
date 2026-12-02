-- Onboarding screen 2 (Dec 2, Jed; SPEC, User Onboarding): how a new announcer
-- heard about us. Asked once, right after screen 1's Continue.
--
-- - how_heard: the pick, as a code.
-- - how_heard_which: for Search engine, AI, Social media and Other, the one
--   they typed (Jed, Dec 2: they type it, no lists), tidied, 40 characters at
--   most. Only with a pick that asks for it.
-- - how_heard_at: when screen 2 was answered or skipped. Not now on screen 1,
--   and a booth partner's name-only Welcome, skip it too (Jed, Dec 2).
--
-- Everyone who already got past screen 1 (onboarded_at) is marked as past
-- screen 2 as well, so the old accounts aren't asked when they next sign in.
-- Written only for the signed-in account (lib/server/onboarding.ts takes the
-- session's id first). Codes and the typed name only.

alter table users
  add column how_heard text
    constraint users_how_heard_check check (how_heard in ('announcer', 'search', 'ai', 'social', 'other')),
  add column how_heard_which text
    constraint users_how_heard_which_check check (
      how_heard_which is null
      or (
        char_length(how_heard_which) between 1 and 40
        and how_heard_which !~ '[[:cntrl:]]'
        and how_heard is not null and how_heard in ('search', 'ai', 'social', 'other')
      )
    ),
  add column how_heard_at timestamptz;

update users set how_heard_at = onboarded_at where onboarded_at is not null;
