-- A short lockout after wrong passwords (Jed, Nov 30, 2026; build phase 4):
-- five wrong tries in a row for one address pause password sign-in for that
-- address for 15 minutes. Google sign-in and "Forgot password?" are never
-- paused, so the account's owner always has a way in.
--
-- The table is keyed by the SHA-256 of the address as typed (lowercased), not
-- by the account. That is on purpose:
--   - an address with no account is counted exactly like one with an account,
--     so the pause can't be used to find out who has an account;
--   - the table holds no email address, only its hash.
-- It is not owner data and has no owner_id: there may be no account at all.
--
-- The numbers (5 tries, 15 minutes) live in lib/server/lockout.ts, which is
-- the only code that reads or writes this table. A row is deleted when its
-- address signs in, and old rows by the daily cleanup.

create table signin_lockouts (
  email_hash text primary key check (email_hash ~ '^[0-9a-f]{64}$'),
  -- Wrong tries in a row. Starts again at 1 once the last one is old.
  failures smallint not null check (failures between 1 and 100),
  last_failed_at timestamptz not null default now(),
  -- Set when the tries run out. Null, or in the past, means not paused.
  locked_until timestamptz
);

create index signin_lockouts_last_failed_idx on signin_lockouts (last_failed_at);

comment on table signin_lockouts is
  'Wrong password tries per address (SHA-256 of the lowercased address, never the address). Five in a row pause password sign-in for 15 minutes. Not owner data: an address with no account is counted the same.';
