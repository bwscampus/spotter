-- Jed printed only 25 of the 40 Founding Announcer cards (Dec 9), so 15 unused codes go (0058 added them).
-- Only a code nobody has used is deleted: a code with redeemed_by or redeemed_at set stays, untouched.
-- A code that doesn't exist (or was already removed) is simply skipped, so this is safe to run twice.
-- users.free_forever already exists (0055), and redeeming a code sets it with founding_announcer
-- (lib/server/repo/promo.ts), so no column is added here.

delete from promo_codes
 where code in (
   'SC-4595', 'SC-7521', 'SC-8435', 'SC-7249', 'SC-3687',
   'SC-8670', 'SC-7125', 'SC-6163', 'SC-3037', 'SC-4136',
   'SC-2013', 'SC-6328', 'SC-8796', 'SC-5229', 'SC-9604'
 )
   and redeemed_by is null
   and redeemed_at is null;
