-- When each game was made (Dec 2, Jed; SPEC, Home Screen: "Games created"
-- over 1w, 1m, 6m, 1y, YTD or all time). A draft has no start, so nothing
-- said when it was created until now.
--
-- Games already made get their best guess: when they started, else their
-- date, else now. New rows take now().
--
-- PRIVACY, unchanged: one timestamp.

alter table called_games add column created_at timestamptz;

update called_games set created_at = coalesce(started_at, game_date::timestamptz, now());

alter table called_games
  alter column created_at set default now(),
  alter column created_at set not null;

-- "My games made since …" (lib/server/repo/home.ts).
create index called_games_owner_created_idx on called_games (owner_id, created_at);
