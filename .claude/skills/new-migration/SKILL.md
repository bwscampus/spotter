---
name: new-migration
description: The steps for a database change in this repo, a new table above all: a new numbered SQL file in db/migrations/, owner_id with composite foreign keys, the app role check, and npm run test:db. Use whenever a change needs a table, a column, a constraint, a function or a view.
---

# A new migration

Schema changes are SQL files in `db/migrations/` and nothing else. `scripts/migrate.mjs` applies them by name, in order, on every deploy and records each in `schema_migrations`. Never change a production schema by hand.

## 1. A new file, numbered after the last one

- Look at `ls db/migrations | tail -1` and take the next number: `00NN_what_it_does.sql`.
- **Skip `0032`.** testrun2's database already applied a `0032_signup_source.sql` from commits reset away on Nov 29.
- **Never edit an old migration**, even a typo: write a new one.
- Keep `users` and `sessions`, and drop no old table or column until a week after launch, so `v1` can still run against the same database.
- Start the file with a comment that says why, with the date, as the others do.

## 2. A new table

- It references its owner: `owner_id uuid not null references users (id) on delete cascade`.
- A child row is pinned to its parent's owner with a **composite foreign key**, so a row can never point across accounts. Give the parent `unique (id, owner_id)`, and the child `foreign key (parent_id, owner_id) references parent (id, owner_id) on delete cascade`, like `roster_players` to `rosters` or `schedule_games` to `rosters`.
- A database function the app calls takes the owner first (`p_owner uuid`), and the route passes the session's user id. There is no row-level security and no `auth.uid()`.
- `app_rw` gets select, insert, update and delete on every `public` table by default (`scripts/migrate.mjs`). A table the app must not touch directly goes in another schema, like `admin`, with no grants.
- Owner data is read and written only through an owner-scoped repo in `lib/server/repo/`, whose functions take the owner's id first and filter by it. A foreign id is a 404.

## 3. Analytics event names

`app_events_name_check` must list exactly `EVENT_NAMES` in `lib/analytics/events.ts` (`test/analyticsEvents.test.ts` compares them with the newest migration that sets it). **The check is `NOT VALID`** since 0033, because production keeps old `stats.*` rows from the removed live stats. A migration that changes it must drop it and add it back `NOT VALID`:

```sql
alter table app_events drop constraint app_events_name_check;
alter table app_events add constraint app_events_name_check check (name in (...every name...)) not valid;
```

Change `EVENT_NAMES` in the same change.

## 4. The app role check

Add what the app's role must be able to do, and what it must be refused, to `scripts/check-app-role.mjs` (an `expectRefused` for a cross-owner row, for example).

## 5. Tests and checks

- Database tests go under `test/db/`, run by `npm run test:db`: owner scoping on every route that takes an id, and the migration itself when it moves data.
- Run them against a real Postgres (CLAUDE.md, "Local database"):

  ```bash
  npm run db:migrate && npm run db:migrate   # the second run is a no-op
  node scripts/check-app-role.mjs
  npm run test:db
  npm run check && npm run build
  ```

- Run the `production-standard` skill: a migration always counts, and fix any Critical or High finding.
