-- The Games tab (Dec 2, Jed; SPEC, Home Screen "Games" and "Scheduled Games"):
--
-- - reminders: each scheduled game's reminder email switch, on by default
--   (SPEC, Emails: "All are on by default"). Nothing sends yet; the emails
--   come in phase 6 and read this.
-- - home_score, away_score: the final score, which the Games tab shows for a
--   completed game. Null until the post-game recap asks for it (Jed's answer
--   17, "asked for on the recap").
--
-- PRIVACY, unchanged: a switch and two numbers.

alter table called_games
  add column reminders boolean not null default true,
  add column home_score smallint check (home_score between 0 and 999),
  add column away_score smallint check (away_score between 0 and 999),
  -- A final score is both numbers or neither.
  add constraint called_games_score_check check ((home_score is null) = (away_score is null));
