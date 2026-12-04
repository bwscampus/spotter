-- The live screen (Phase 5, Dec 3, Jed):
--
-- - rosters.storylines and rosters.coach: a team's own storylines and its
--   coach line. Claude picks them up from any upload that has them, even a
--   roster-and-stats file with one storyline in it; they're edited on the
--   team's page and shown in the live screen's left column only when they
--   exist ("the name of the game is dynamic"). Up to 8 short headlines
--   (BUILD_PROGRESS, answer 11), 120 characters each, which the app enforces
--   line by line; the database holds the total.
-- - users.board_layouts: the board each sport opens with, the one last used,
--   such as {"basketball": "c"}. A sport with no entry shows the one-time
--   picker when Start game is pressed (Jed: "C should not be a default").
--
-- PRIVACY: storylines and the coach's name are what the person typed or
-- uploaded about their own team, like player facts (0029); no new kind of
-- personal data. The layout map is a setting.

alter table rosters
  add column storylines text[] not null default '{}'
    check (cardinality(storylines) <= 8 and char_length(array_to_string(storylines, '')) <= 960),
  add column coach text check (coach is null or char_length(btrim(coach)) between 1 and 80);

alter table users
  add column board_layouts jsonb not null default '{}'::jsonb check (jsonb_typeof(board_layouts) = 'object');
