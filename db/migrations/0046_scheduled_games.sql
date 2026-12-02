-- Scheduled games (Dec 2, Jed; SPEC, Create Game): Create Game's Schedule
-- game asks one thing, the start time, which the reminder emails will run on.
-- A scheduled game is a draft (0025) with these added:
--
-- - starts_at: the start time, as an instant. Null on drafts made before this
--   migration, and on live and ended games.
-- - time_zone: the announcer's browser time zone ("America/Chicago") when it
--   was scheduled, so an email can say the time as they picked it.
-- - neutral_site: the stadium button between the two team lines.
-- - name_picks: for each "Same or similar names" group, the player the
--   announcer picked to open on the last name alone. roster_players ids, never
--   names. An array can't carry a foreign key, so the app keeps only ids from
--   the game's two teams (lib/server/repo/games.ts), and the live board will
--   ignore any id that no longer matches a player.
--
-- game_date stays required on a draft: it is the start time's date where the
-- announcer is, and the stale-draft cleanup (delete_stale_drafts) keeps using it.
--
-- PRIVACY, unchanged: no player names, no transcript. Ids, a time and a zone.

alter table called_games
  add column starts_at timestamptz,
  add column time_zone text check (char_length(time_zone) between 1 and 64),
  add column neutral_site boolean not null default false,
  add column name_picks uuid[] not null default '{}' check (cardinality(name_picks) <= 100),
  -- A start time and its zone come together.
  add constraint called_games_starts_zone_check check ((starts_at is null) = (time_zone is null));
