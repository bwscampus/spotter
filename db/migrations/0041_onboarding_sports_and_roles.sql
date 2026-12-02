-- Onboarding screen 1 (Dec 2, Jed; SPEC, User Onboarding): name, the sports a
-- new announcer calls, and the kind of announcing, right after their first
-- sign-in. It reuses "About you"'s columns from 0023 and 0026 (sports,
-- other_sports, announcer_roles, onboarded_at), and only widens what they accept:
--
-- - sports gains 'ice_hockey', one of the five the spec offers. Soccer,
--   softball, lacrosse, water polo and other stay: they're the dotted
--   "coming soon" picks, kept so Jed can see what to build next.
-- - announcer_roles gains 'play_by_play' and 'color': the new screen asks PA,
--   Play-by-play or Color, without the old TV/radio split. The old codes stay
--   allowed, so rows the old build wrote (and v1) still pass.
--
-- No rows change. Written only for the signed-in account
-- (lib/server/onboarding.ts takes the session's id first). Codes only.

alter table users drop constraint users_sports_check;
alter table users
  add constraint users_sports_check check (
    sports <@ array[
      'football', 'basketball', 'ice_hockey', 'volleyball', 'baseball',
      'soccer', 'softball', 'lacrosse', 'water_polo', 'other'
    ]::text[]
    and cardinality(sports) <= 10
  );

alter table users drop constraint users_announcer_roles_check;
alter table users
  add constraint users_announcer_roles_check check (
    announcer_roles <@ array[
      'public_address', 'play_by_play', 'color',
      'tv_pbp', 'tv_color', 'radio_pbp', 'radio_color'
    ]::text[]
    and cardinality(announcer_roles) <= 7
  );
