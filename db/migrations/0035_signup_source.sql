-- Where an account came from, saved once when it is made (Jed, Nov 30, 2026;
-- build phase 4). It answers one question: which page of the website brings
-- people in. It is never changed afterwards and says nothing about a person
-- beyond the page they clicked "Try it free" on.
--
-- signup_source   the page: the home page, How it works, the demo, the
--                 header's button, a booth partner's invite, or "direct" when
--                 nothing said. Only these words are accepted.
-- signup_utm_*    the three campaign words a link to the sign-up page may
--                 carry (?utm_source=...). Lowercase letters, digits, dot,
--                 dash and underscore, 40 characters at most: a code, never a
--                 sentence, so nothing personal can ride in.
--
-- Accounts made before this have nulls: nobody recorded where they came from.
--
-- Numbered 0035. testrun2's database once applied a 0032_signup_source.sql
-- from commits that were reset away; it added an analytics event and a view,
-- not these columns, and 0033 has since set the event list again. "if not
-- exists" all the same, so this runs cleanly on every database.

alter table users
  add column if not exists signup_source text,
  add column if not exists signup_utm_source text,
  add column if not exists signup_utm_medium text,
  add column if not exists signup_utm_campaign text;

alter table users
  add constraint users_signup_source_check
    check (signup_source is null or signup_source in ('landing', 'how', 'demo', 'header', 'not_found', 'booth', 'direct')),
  add constraint users_signup_utm_check
    check (
      (signup_utm_source is null or signup_utm_source ~ '^[a-z0-9_.-]{1,40}$')
      and (signup_utm_medium is null or signup_utm_medium ~ '^[a-z0-9_.-]{1,40}$')
      and (signup_utm_campaign is null or signup_utm_campaign ~ '^[a-z0-9_.-]{1,40}$')
    );
