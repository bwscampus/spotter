-- Onboarding screen 3 (Dec 1, Jed; SPEC, User Onboarding): upload the first
-- roster and see its board.
--
-- - first_roster_at: when screen 3 was done, by making a team from an upload
--   or by its own Not now. Screen 1's Not now doesn't skip it (Jed, Dec 1);
--   a booth partner's name-only Welcome does (SPEC: an invited partner gives
--   only their name).
--
-- Accounts that already have a team are marked done, so nobody who has a
-- roster is asked for a first one. Everyone else meets screen 3 the next time
-- they open the app on a laptop. Written only for the signed-in account
-- (lib/server/onboarding.ts and lib/server/firstTeam.ts take the session's id).

alter table users add column first_roster_at timestamptz;

update users u
   set first_roster_at = now()
 where exists (select 1 from rosters r where r.owner_id = u.id);
