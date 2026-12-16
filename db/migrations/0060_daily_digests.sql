-- The daily "who signed up" email (Jed, Dec 14; lib/server/signupDigest.ts). The hourly timer claims a day
-- here before it sends, so a restart, a second replica or the next tick never sends the same day twice.
-- One row per day and kind: the Pacific date the email covers, never a name or an address. It belongs to
-- no account (it's the server's own note), so it has no owner_id. sent_at stays empty while the send is
-- under way; a claim left empty (the server stopped mid-send) can be taken again after an hour.

create table daily_digests (
  day date not null,
  kind text not null check (kind in ('signups')),
  claimed_at timestamptz not null default now(),
  sent_at timestamptz,
  primary key (day, kind)
);
