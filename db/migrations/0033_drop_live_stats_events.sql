-- Live stats from the announcer's voice is gone for good (Nov 29, docs/SPEC.md
-- sections 12 and 13): the engine, its route and its events were removed.
--
-- Numbered 0033, not 0032: testrun2's database already applied a
-- 0032_signup_source.sql from commits that were reset away (they are in the
-- Nov 29 branch bundle), so no file here takes that number.
--
-- 1. admin.metrics_stats read only the live stats events and game.ended's
--    token props. Nothing sends them any more, so the view goes.
-- 2. The five stats.* names leave app_events_name_check, which must equal
--    EVENT_NAMES in lib/analytics/events.ts exactly. Production keeps its old
--    stats.* rows, so the check is added NOT VALID: it holds every new row and
--    leaves the old ones alone. Any later migration that changes this check
--    must add it back NOT VALID too, or it fails on those rows.
--
-- The called_games and shared_game_logs columns from live stats
-- (stats_enabled, stat_plays_added, stat_plays_undone) and the 'livestats'
-- usage route stay: v1 still writes them, and old rows hold them.

drop view if exists admin.metrics_stats;

alter table app_events drop constraint app_events_name_check;

alter table app_events add constraint app_events_name_check check (
  name in (
    'account.signed_up',
    'prep.import_started',
    'prep.import_finished',
    'prep.roster_saved',
    'prep.cards_previewed',
    'prep.heard_as_suggested',
    'prep.heard_as_accepted',
    'prep.heard_as_skipped',
    'game.started',
    'game.mic_started',
    'game.mic_stopped',
    'game.ended',
    'names.card_removed',
    'names.roster_refreshed',
    'onboarding.about_saved',
    'onboarding.about_skipped',
    'onboarding.step_done',
    'onboarding.skipped',
    'game.draft_saved',
    'game.draft_started',
    'game.draft_deleted',
    'names.scoring_view',
    'booth.invite_created',
    'booth.joined',
    'booth.guest_signed_up',
    'booth.guest_removed'
  )
) not valid;
