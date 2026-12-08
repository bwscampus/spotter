-- Browser check (Dec 2): an account made in Safari on a laptop must pass the
-- mic check before its first game (SPEC, Sign-In Screen: "Safari users can sign
-- up but must pass the mic check first"). Better Auth sets it when the account
-- is made (lib/server/betterAuth.ts, databaseHooks); the mic check, when it is
-- built, clears it. Every account before this was made elsewhere: false.
alter table users add column mic_check_required boolean not null default false;
