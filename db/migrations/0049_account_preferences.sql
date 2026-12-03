-- The profile window's settings (Dec 2, Jed; SPEC, Top-Right Corner Profile):
--
-- - display_mode: Light or Night booth ("a dimmer, warmer 'Night booth' tone").
--   Saved on the account so every laptop opens in it (Jed, Dec 2); the browser
--   also remembers it, so a page never flashes light first.
-- - reminder_emails, recap_emails: Notifications ("turn the reminder and recap
--   emails on or off"), on by default (SPEC, Emails). Off for reminders wins
--   over every game's own switch (0047). Nothing sends until phase 6.
--
-- PRIVACY: three settings, no new personal data.

alter table users
  add column display_mode text not null default 'light' check (display_mode in ('light', 'night')),
  add column reminder_emails boolean not null default true,
  add column recap_emails boolean not null default true;
