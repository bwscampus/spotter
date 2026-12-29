# Dev notes

How this repo is set up, and what has already gone wrong once. The rules are in `docs/TECH_RULES.md`; the reasons for technical choices are in `docs/DECISIONS.md`.

## The app today

- **Next.js 16.4 (App Router, TypeScript strict)** with Next's new-app defaults: Cache Components, partial prefetching, and Tailwind 4 through Turbopack's CSS loader (`next.config.ts`; no PostCSS config). Read the guide in `node_modules/next/dist/docs/` before using a Next API (AGENTS.md).
  - With Cache Components, `export const dynamic` is not allowed. A route that must answer every request calls `await connection()` from `next/server` (`app/api/health/route.ts`).
- **shadcn/ui** (`components.json`, style `base-nova`, on Base UI) puts components in `components/ui/`. Add them with `npx shadcn@latest add <name>`. Its `cn` helper is the `cn` package (shadcn's own), re-exported from `lib/utils.ts`.
- **Routes:** `/` (a placeholder for the landing page, `app/(landing)`), `/home`, `/teams` and `/games` (`app/(app)`, signed in only), `/privacy`, `/terms`, `/contact` and `/about` (`app/(site)`), `/sign-in`, `/auth/verify` and `/reset-password` (`app/(auth)`), all empty for now but sign-in; each group's layout is a `PageFrame` (`components/shell/`). Link paths are in `lib/nav.ts`. Also `/api/auth/*` (Better Auth), `/api/health` (Railway's health check; it pings the database), `/api/deepgram/token` and `/api/deepgram/check-keyterms`. They are signed-in routes: the server half of sign-in (`lib/server/auth.ts`, `session.ts`) is kept, but there are no sign-in screens yet.
- **The live screen** (`app/(live)/games/[id]/live`, Phase 5): its own route group with no header. `components/live/` holds the frame (`LiveScreen`, `Frame`, `LayoutPicker`), the built-in prep board (`prep/`, with its sections, stats and placing in `lib/live/prep/`; every sport and view with made-up teams at `/dev/styleguide/prep-board?sport=&view=&open=1`), number rows and uploaded boards (`layouts/`), and `boardWriter.ts`, which opens tiles by DOM writes only (TECH_RULES rule 1). The data is built once on the server (`lib/server/repo/live.ts`, `lib/live/board.ts`). Every file there is under a folder named `live`, so `test/motionBoundary.test.ts` keeps Motion and glass out.
- **The post-game recap** (`app/(app)/games/[id]/recap`, Dec 5): `lib/recap/` holds its rules as plain functions. `tally.ts` counts during the game, in memory (it's on the voice path in `test/cardPathIsolation.test.ts`); `checkpoint.ts` keeps the counts across a reload (localStorage, never from the voice path); `clean.ts` checks them on the server; `summary.ts` makes the two lists; `teach.ts` decides whether a heard spelling may be taught. `components/recap/Recap.tsx` draws the page for both the real route (`RecapScreen.tsx`, which adds what the browser's log knows) and the mockup at `/dev/styleguide/recap`. The server side is `lib/server/repo/recap.ts` and End game (`endGame` in `repo/games.ts`).
- **Game-day emails** (Dec 6): `lib/email/` holds the words (`gameEmails.ts`, `offSeason.ts`, drawn by `layout.ts`) and when each is due (`schedule.ts`), all plain functions; every email is drawn at `/dev/styleguide/emails`. `lib/server/emailJob.ts` sends what's due, reading through `lib/server/repo/emails.ts` and claiming each email in `email_sends` (0053) so it goes once. Railway's `game-emails` cron service (testrun2) runs it every 10 minutes by posting to `/api/cron/emails` with `Authorization: Bearer $CRON_SECRET`. The "Turn off …" link is `/unsubscribe?t=…` (`lib/server/unsubscribe.ts`, `app/api/unsubscribe`). Locally, set `CRON_SECRET` in `.env.local` and post to `http://localhost:3000/api/cron/emails` with it: without `RESEND_API_KEY` nothing is sent, and with `EMAIL_OUTBOX` set each email's kind, address, subject and unsubscribe link are written there. Tips and season emails wait until `MAILING_ADDRESS` is set.
- **Daily sign-up email** (Dec 14): `lib/server/signupDigest.ts`, tried on each hourly housekeeping tick; the words are `lib/email/signupDigest.ts` (the subject and line format are read by Jed's morning brief, so don't reword them). On the first tick at or after 6 AM Pacific it emails `DAILY_SIGNUPS_TO` the previous Pacific day's new accounts, claimed in `daily_digests` (0060) so a day goes once. It does nothing without `DAILY_SIGNUPS_TO` or `RESEND_API_KEY`. Set on production only.
- **Database:** plain SQL in `db/migrations/`, applied by `scripts/migrate.mjs` (`npm run db:migrate`, and `npm start` runs it before `next start`). The `pg` driver, through `lib/server/db.ts`.
- **Prettier** formats at 160 columns (`.prettierrc.json`). `.prettierignore` keeps it off the engine, which is held byte for byte, and off the design files, docs, migrations and Markdown. A hook runs it on every file Claude edits; `npm run format` does the whole repo.
- **Railway** (`testrun2` environment): Railpack, build `npm run build`, start `npm run start`, health check `/api/health` (120 s), 0.5 vCPU and 500 MB. `lib/server/config.ts` refuses to start on Railway without `DATABASE_URL` (as `app_rw_login`, private host), both Google client IDs, `RESEND_API_KEY`, `EMAIL_FROM`, an https `APP_URL`, `OPENROUTER_API_KEY` and a `CRON_SECRET` of 32 characters or more.
- The desktop app's Browser pane starts `npm run dev` on port 3000 from `.claude/launch.json`.

## Sign-in

- **Better Auth** (`lib/server/betterAuth.ts`, `getAuth()`): Google and an emailed link, on the existing `users` table plus `auth_sessions`, `auth_accounts`, `auth_verifications` and `auth_rate_limits` (`0039_better_auth.sql`). `lib/server/auth.ts` (`getViewer`, `requireUser` and the rest) reads its session.
- **The gate** is `proxy.ts`: a signed-in path (`SIGNED_IN_PATHS` in `lib/nav.ts`, which must equal the `(app)` folders and the matcher; `test/nav.test.ts` checks) without a session goes to `/sign-in?next=…`. A new signed-in page means a new entry in both.
- **Env:** `BETTER_AUTH_SECRET` (different per environment), `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL` (Better Auth's base URL: it must be the address the browser uses, or Better Auth refuses the origin).
- **Without `RESEND_API_KEY`** the dev server prints the sign-in link in its log. The browser tests read links from `EMAIL_OUTBOX` (`e2e/helpers.ts`, `signIn`).
- **Google** needs `<APP_URL>/api/auth/callback/google` in the OAuth client's "Authorized redirect URIs", for every environment.
- **Browsers** (`lib/device.ts`, `proxy.ts`): a laptop browser we don't support sees `/use-chrome` in place of sign-in and app pages. Tests fake a browser with Playwright's `userAgent` (and `isMobile`/`hasTouch` for phones): `e2e/browsers.spec.ts`. Without a User-Agent a request counts as an unknown browser.
- **Phone to laptop** (`lib/server/laptopHandoff.ts`): `/api/auth/laptop-handoff/send` (the phone's continue page) and `/api/auth/laptop-handoff/verify` (the emailed link).

## Design system

- **Direction A, "Clear booth"** (Jed, Dec 1): Booth · Azure, Albert Sans light, generous space, glass. See it all at `/dev/styleguide`, and a whole screen at `/dev/styleguide/home`. Both show under `next dev` and on testrun2 only (`proxy.ts`, `lib/devPages.ts`).
- **Tokens:** `app/globals.css` (the `--sc-*` variables, per mode), mirrored in `lib/design/tokens.ts`. Use the Tailwind names: `bg-page`, `bg-surface`, `text-ink`, `text-slate`, `border-rule` (quiet lines), `border-edge` (edges of controls, 3:1), `bg-azure`, `text-azure`, `bg-signal` (fill only), `text-warning`, `text-danger`. Text sizes: `text-body` (18), `text-lead`, `text-title`, `text-heading`, `text-display`, `text-hero`. Space: `px-gutter`, `mt-block`, `mt-section`. Corners: `rounded-pill`, `rounded-glass`, `rounded-tile`.
- **Night booth:** `data-mode="night"` on `<html>`. Every token changes with it, so a component never checks the mode.
- **Components:** `components/ds/`.
  - `Button`, `ButtonLink`: primary, glass and quiet. One primary per area.
  - `LineInput`, `SearchLine`: lines, not boxes.
  - `Switch`, `NavTabs` (page links), `LineTabs` (a group of toggle buttons, like the time period; not ARIA tabs).
  - `Tile`, `UploadRow`: the only boxes.
  - `GlassPanel` (frosted) and `GlassAccent` (liquid, a few hero spots only).
  - `Sparkline`, `StaleWarning` (its own file: hover, focus and Escape), `TopBar`, `BottomBar`, `ProfileButton`, `MotionRoot`.
  - The app's header is `components/shell/AppHeader.tsx` (TopBar, NavTabs, Create game, ProfileButton); pages get it through `PageFrame`. Empty pages use `components/shell/Placeholder.tsx`.
  - `GlassAccent` measures its column and content itself: give it no sizes.
  - New shared components go in `components/ds/` and on the styleguide.
- **Motion:** `lib/motion/presets.ts` inside `<MotionRoot>`. Never on the live board, whose one animation is dragging (`components/live/prep/useDrag.ts`, `element.animate`): `test/motionBoundary.test.ts` and the `[data-live-board]` CSS guard hold that. Give the board's root `data-live-board`.

## Parked tests

`test/parked/` holds nine engine tests that went through code the clean slate removed (the game builder, the old board and mic screens). They aren't run. Rewrite each against the new build when what it needs exists again, and move it back into `test/` (`test/parked/README.md`).

## Branches and deploys

- The repo has exactly three branches: `main`, `v1` and `testrun2`, plus short-lived work branches that are deleted once merged.
- `v1` is a frozen copy of the old `main` (Nov 29, `2697185`). Never change it.
- `testrun2` is where this version is built. Work happens on short branches off `testrun2`, with a pull request into `testrun2`. Never open one into `main`.
- At launch, `testrun2` merges into `main`.
- Merge commits, not squashes. Railway's `testrun2` environment deploys `testrun2`; production deploys `main`.
- A full backup of every branch as of Nov 29 is `~/spotter-all-branches-2026-11-29.bundle` on Jed's Mac (never on GitHub). The old `testrun2` as of Dec 1 is the tag `mvp-testrun2-final`.

## Local database

There is no staging; CI and a local run are the test.

- **Jed's Mac (no Docker): a persistent PGlite** in `~/spotter-local-db/`, outside the repo (Dec 1).
  - Start it with `node ~/spotter-local-db/serve.mjs` before `npm run dev` or `npm run test:e2e`. It serves `127.0.0.1:55434` and keeps its data in `~/spotter-local-db/data`.
  - `.env.local` points `DATABASE_URL` and `MIGRATION_DATABASE_URL` at `postgresql://postgres:postgres@localhost:55434/postgres`, which holds no secret.
  - To wipe it: stop it, delete `data`, start it again, then `npm run db:migrate`.
  - Migrate applies every migration, then stops at the app role step ("tuple concurrently deleted", a PGlite quirk).
  - PGlite holds one database only, so it can't run `scripts/check-app-role.mjs` or `test/db/draftMigration.test.ts`. CI's `db` job runs both, on Postgres 18.
- **A session's own throwaway database:** an in-memory PGlite (`npm i @electric-sql/pglite@0.3 @electric-sql/pglite-socket@0.0.22` in a scratch folder, served with `new PGLiteSocketServer({ db: await PGlite.create(), port, host: "127.0.0.1", maxConnections: 20 })`). Use a port other than 55434, which may be Jed's, and pass both database URLs on the command line.
- **Docker:** `docker run -d --name spotter-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=spotter -p 55432:5432 postgres:18`, then `MIGRATION_DATABASE_URL=postgresql://postgres:postgres@localhost:55432/spotter APP_DB_PASSWORD=local npm run db:migrate`, and `DATABASE_URL=postgresql://app_rw_login:local@localhost:55432/spotter` for `test:db`, `dev` and `test:e2e`.
- **Practice data:** `npm run db:seed-practice -- --email <you>` loads the made-up Ashford Glen Falcons and Kettle Creek Comets (`lib/practice/basketball.json`) and their Dec 11 game into an account that has signed in once. Running it again replaces the two teams. On testrun2 it runs over `railway ssh` (`cd /app && node scripts/seed-practice.mjs --email …`), only on Jed's YES. Change a player there, not in the database, and keep `docs/practice-script.md` and `e2e/fixtures/basketball-call.txt` in step (`test/practiceData.test.ts`).
- **Don't use the Railway project `spotter-dev`** (Jed, Dec 1). It has no public address, and its Postgres presents a self-signed certificate, which `scripts/ssl.mjs` refuses.

`npm run test:db` makes throwaway databases as the owner, so set `MIGRATION_DATABASE_URL` too.

### testrun2's database

testrun2's Postgres has no public address: it is reachable only from inside Railway, on `postgres.railway.internal`. To run SQL or migrations there, run the command inside testrun2's app with the Railway CLI:

```bash
railway ssh -p 0cf6dedf-4e5a-4396-a2a0-f8ef34d88fb0 -e testrun2 -s spotter -- sh -c "cd /app && npm run db:migrate"
```

- The container already holds the database URLs, so no secret reaches the Mac.
- Before anything that changes data, print `RAILWAY_ENVIRONMENT_NAME` and the database's `pg_control_system().system_identifier` (testrun2's is `7695089524351545403`), show Jed, and wait for his YES.
- Never pass production's environment.
- On Dec 1, Jed had testrun2's `admin` and `public` schemas dropped and every migration re-applied, leaving 0 accounts.

## Events, admins and plans (Dec 6)

- **Events** (`lib/analytics/events.ts` is the list; `docs/TECH_RULES.md` rule 4 the rule) are kept only where `RAILWAY_ENVIRONMENT_NAME` is set (`production`, or `preview` for any other Railway environment) or `RECORD_EVENTS=1` (the e2e server). A new event name goes in a migration's `app_events_name_check` (NOT VALID) and `EVENT_NAMES` together (`test/analyticsEvents.test.ts`).
- **Making an admin:** only the database owner can set `users.is_admin` or the plan fields (`guard_user_admin`, `guard_user_plan`, `is_app_role()` in 0055). On testrun2 or production, over `railway ssh` as for SQL above, with the environment and system identifier shown to Jed and his YES: `update users set is_admin = true where email = '<the address>'`. Locally the owner is `postgres`.
- **Charging** stays off until `CHARGING` in `lib/plans.ts` is true and Stripe is built (SPEC, Pricing).

## Live stats from SIDEARM (Dec 29)

- **Turn it on:** set `LIVE_STATS_ACCOUNTS` (emails, comma separated) on Railway, and nothing else. The feed is public. Then Games, Live stats on a basketball game, paste the school's live stats page, Check, Save.
- **Before tip-off** SIDEARM still shows the school's last game. Check says which one, saving is fine, and the board shows no live numbers until the feed has a game on this game's date between these two teams. So the game's date in StatCast has to be right.
- **If SIDEARM ever gives a key:** `SIDEARM_API_KEY`, `SIDEARM_API_KEY_HEADER` (`X-API-Key` unless told otherwise; `Authorization: Bearer` works) and, for another host, `SIDEARM_API_BASE_URL`.
- **Field names** are in `lib/live/stats/sidearm.ts`, from a real finished women's game. Not yet seen: a game in progress, men's, overtime. `test/fixtures/sidearmGame.ts` has the same shape with made-up names.
- **Never** commit a real feed: it has players' names.

## Launch day (items 9 and 10)

In this order, after the launch-ready PR merges into `testrun2`. Production steps go through the Railway MCP or CLI with the production environment named, and every data change waits for Jed's typed YES at that moment.

1. **Production variables** (names only in chat; never print a value). Set by Claude: `CRON_SECRET` and `APP_DB_PASSWORD` (generated), `BETTER_AUTH_SECRET` (generated), `APP_URL=https://thestatcast.com`, `EMAIL_FROM` (`StatCast <team@updates.thestatcast.com>`), `DATABASE_URL` as `app_rw_login` on `postgres.railway.internal` (built from Railway's Postgres references), `MIGRATION_DATABASE_URL` (the owner's, private host). Set by Jed: `RESEND_API_KEY` (a new key), `OPENROUTER_API_KEY`, `DEEPGRAM_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (and `https://thestatcast.com/api/auth/callback/google` in Google's console), `EMAIL_REPLY_TO` (the domain's shared inbox), `MAILING_ADDRESS`. Delete `SENTRY_DSN`. `.railway/railway.ts` lists every name.
2. **The `game-emails-production` cron service** on production, as in `.railway/railway.ts` (every 10 minutes; `APP_URL` and `CRON_SECRET` reference the app's). `game-emails` is testrun2's own.
3. **Monitoring and backups:** a Railway monitor on `https://thestatcast.com/api/health`; on production's Postgres volume, a **daily** backup schedule only. Railway keeps daily backups 6 days, which is what Privacy promises ("within 7 days"); weekly (27 days), monthly (89 days) or point-in-time recovery (about 4 weeks) would break that promise, so don't turn them on without changing Privacy.
4. **`main`'s ruleset:** nothing to do. It requires `check` and `db`, and CI runs jobs with those names (Dec 7). It doesn't require `ci`, so before merging into `main`, see that `ci` is green too.
5. **The production wipe** (item 10). Read-only first: print `RAILWAY_ENVIRONMENT_NAME`, `pg_control_system().system_identifier`, the newest row of `schema_migrations` and the count of `users`, and stop for Jed's typed YES. Then one transaction as the owner: `drop schema admin cascade; drop schema public cascade; create schema public;` (the roles survive). The old `v1` app stops working at that moment.
6. **The launch PR**, `testrun2` into `main`, with Auto-fix on. Jed merges it. The deploy's `npm start` applies every migration.
7. **Check:** every migration in `db/migrations/` in `schema_migrations`, 0 accounts, `/api/health` ok, Google sign-in reaches Google on thestatcast.com, the cron's next run gets 200. Then Jed signs up and, on his YES, his account is made an admin (above).

**Restoring production's database** (DB-5): Railway, the Postgres service, Backups: pick the backup and Restore. Railway mounts a new volume with it and keeps the old one unmounted, so nothing is lost by trying; redeploy the app after. Then check `schema_migrations` against `db/migrations/` and `/api/health`. Rolling the app back is Railway's Deployments, Redeploy on the last good one; a migration is never rolled back, only followed by a new one.

**Reading errors:** each server error is one JSON line in the app's logs, `"event":"request_error"` with `request_id` (Railway's HTTP logs show the same id), the route pattern, and the error's name, code and digest (`lib/errorLine.ts`).

## Claude Code setup (`.claude/`)

- `settings.json`:
  - Env files are denied to Read.
  - PreToolUse: `hooks/protect-ported.mjs` refuses edits under `lib/matching/`, `lib/deepgram/` and `lib/audio/`.
  - PostToolUse: `hooks/format-edited.mjs` runs Prettier on every file Claude writes or edits, skipping anything `.prettierignore` names or outside the repo.
  - Stop: `hooks/stop-check.mjs` runs `npm run check` and sends Claude back to fix it if it fails.
- `agents/spec-reviewer.md`: compares a branch's changes with `docs/SPEC.md` and `docs/TECH_RULES.md` and lists the gaps. Run it before telling Jed a PR is ready.
- `skills/new-migration/`: the steps for a new table.
- `launch.json`: the dev server for the desktop app's Browser pane (`npm run dev`, port 3000).

## Traps this project has already fallen into

Many name files the clean slate removed (they are at `mvp-testrun2-final`); the lessons still hold.

- **PDF.js detaches the array you open a PDF with.** Always use `openPdf` from `lib/pdf.ts`.
- **A nullable enum in a structured output schema needs `anyOf`.** `test/extractionSchema.test.ts` guards this.
- **`proxy.ts` makes Next buffer the request bodies it matches** and silently truncate them. Its matcher skips `/api/*`; keep it that way.
- **Deleting a route breaks `tsc` and `next build` until `.next/dev/types` is cleared** (`rm -rf .next/dev/types`, with no dev server running).
- **`numerals=true` rewrites more than numbers** ("half" is `0.5`), and with `smart_format` off a score arrives as `"14","12"`. Write fixtures from what Deepgram sends.
- **Tailwind only writes CSS for class names it can read in the source**, which is why the card's em sizes are inline styles.
- **`app_rw` has rows on every `public` table** (`scripts/migrate.mjs`). Put a table the app must not touch in another schema, like `admin`.
- **A redirect from a route handler uses a relative `Location`**: behind Railway, `request.url` is `https://localhost:<PORT>/...`.
- **Catching every error in the session check hides Next's own signal.** `lib/server/auth.ts` reads cookies outside its `try`.
- **A markup test that looks for "disabled" matches Tailwind's `disabled:` classes.** Match ` disabled=""`.
- **Two links with the same `key` in one list make the dev server reload the page forever.** Key a list of links by something unique, not by `href` alone.
- **`transition-colors` also fades the outline**, so a focus ring fades in. The new buttons use `transition-[background-color,color]`.
- **Tailwind leaves out a theme variable no class uses.** The new look's tokens are in `@theme static`, so every `--color-sb-*` exists for plain styles too.
- **A stale `.next/dev/cache` makes the dev server reload the page forever** ("HMR hash mismatch") after source edits between Playwright runs. `playwright.config.ts` clears it before starting the server.
- **An open box covers its neighbours**, so a Playwright `click()` on a covered box waits forever. The board tests tap with `dispatchEvent("click")`.
- **"Number fourteen" opens #14 and #40** when a roster has both: the matcher shows both when "teen" and "ty" sound alike. Write expectations from that.
- **The dev server reads `.env.local`, so a browser test that submits a form can send a real email.** `playwright.config.ts` starts the server with an empty `RESEND_API_KEY`. Keep it.
- **Next adds its own `role="alert"` element to every page**, and a section named by its heading answers to `getByLabel`. In a browser test, find an error by its text and a field with `{ exact: true }`.
- **The lint rule about refs treats a whole object as a ref if one of its fields is one.** Take the ref out first (`const { boardRef, ...demo } = useDemoBoard()`), then pass the rest.
- **`router.refresh()` puts back an address changed with `history.replaceState`.** To take a token out of the address bar on a page that then refreshes, use `router.replace(pathname)`.
- **A redirect in `next.config.ts` keeps the old address's query and adds its own**, so `/login?error=recovery` lands on `/forgot-password?error=recovery&expired=1`. Read the one parameter you need; don't match the whole address.
- **`email_tokens` refuses a link that ends before it was made.** A test's "expired" link needs `created_at` in the past too.
- **Two saves to one row at the same instant can hang the in-memory test database (PGlite).** Real Postgres is fine, but a form that saves in two calls should make them one after the other.
- **Football's board draws both tabs' players and hides the other side's** (`data-off`), so a test that counts tiles must leave those out: `[data-tile]:not([data-off])`. Tab switches the tabs there instead of moving the focus; Shift+Tab still moves it.
- **Nothing on the prep board may scroll or be cut.** After a change to it, run `e2e/prepBoard.spec.ts`: it opens 0, 1 and 3 players on one team in every sport and view at three laptop sizes. To look, use `/dev/styleguide/prep-board` with `&size=60` (a big roster) or `&long=1` (the longest storylines).
- **A screen-reader-only label inside a scrolling table can widen the whole page**: an absolutely placed element escapes a scroll box that isn't positioned. Give the scroll box `relative`.
- **The database's `current_date` is UTC, the browser's "today" is local.** Test data with dates must be made in local time (`e2e/session.ts` `localDay`).
- **Port 55433 may already hold another session's PGlite.** Start your own on another port and pass both database URLs on the command line.
- **Prettier must never touch the engine.** A reformatted `lib/matching/` file fails G1. `.prettierignore` keeps Prettier off it; keep those lines there.
- **`liquid-glass-react` uses the class name `glass` on its own element.** A utility called `glass` paints over the liquid effect and turns it grey. Ours are `frosted` and `frosted-strong`; never add a `glass` class.
- **`liquid-glass-react` forces `font: 500 20px system-ui` and a text shadow on what it wraps,** and centres itself with `translate(-50%, -50%)`. `GlassAccent` resets the font and shadow and reserves the height; use it, not the library directly.
- **Under Cache Components, `notFound()` inside a Suspense boundary can't make a 404:** the page's static shell has already gone out with a 200. Gate a whole route in `proxy.ts` (as `/dev` is), and keep `/api` out of its matcher.
- **Cache Components refuses `new Date()` in a prerendered server component.** The bottom bar's year is the spec's fixed 2026.
- **Next's proxy refuses a relative redirect** (`TypeError: Invalid URL`), and behind Railway the request's own host is localhost. `proxy.ts` builds the address from `APP_URL`.
- **Better Auth checks the request's origin against `APP_URL`.** A server on another port (the browser tests' 3123) needs its own `APP_URL`, or every sign-in POST fails; `playwright.config.ts` sets it.
- **With `generateId: "uuid"`, Better Auth leaves ids to Postgres**: every `auth_*` id column needs `default gen_random_uuid()`.
- **A form clicked before React runs submits the browser's own way**, a GET with its fields in the URL. The sign-in form posts and keeps its buttons disabled until hydrated (`useSyncExternalStore`).
- **Next.js loads a server module once for route handlers and again for server actions,** so module-level state isn't shared between them. The booth relay (`lib/server/booth/bus.ts`) keeps its state on `globalThis` for that reason; anything else that must be one per process does the same.
- **`export const dynamic` is refused under Cache Components,** in a route handler too ("Route segment config is not compatible"). Reading the session already makes a route dynamic; leave the line out.
- **The throwaway PGlite for `test:db` keeps its tables after a failed run.** Restart it (`pkill -f throwaway.mjs`, then start it again) before running a database test a second time.
- **A new account stops at `/welcome` first** (onboarding screen 1), and screen 1's Continue stops at `/welcome/how-heard` (screen 2). A browser test that signs up and expects to land on a page goes through `passWelcome` (`e2e/helpers.ts`), which presses Not now on screen 2 too unless told `stayOnHowHeard`; `signIn` does it already unless told `stayOnWelcome`.
- **On CI the first sign-ins pay for compiling `/welcome` and `/home`.** Four workers start at once on a cold dev server, so the first page change after a sign-in step can take well over Playwright's 5-second default. The helpers wait up to 30 seconds for it (`NEXT_PAGE` in `e2e/helpers.ts`). Without it the voice projects, which sign in first, failed at `/welcome/roster` with Not now still working (Dec 4-5).
- **PGlite can run a `test:db` file that makes its own database** if it starts empty, with `create role app_rw` first: its `create database` is a no-op, so everything lands in the one database. Run such files one at a time.
- **Many kept files aren't Prettier-formatted.** Running `npx prettier --write` on a whole folder rewraps a dozen files the change never touched. Format only the files you edit (the hook does).
- **React's Strict Mode runs an effect twice in development**, so a page that sends something on arrival sends twice. `ContinueOnLaptopPage` keeps one request per page load.
- **Two requests at once that write the same unique row lock up PGlite** (it runs one query at a time for every connection); real Postgres makes the second wait. The two-tabs test skips on PGlite and runs in CI.
- **While one connection is inside a transaction, PGlite answers no other connection** (Dec 3: `begin` on one client, `select 2` on another waits forever). Two overlapping requests from one page can deadlock that way, so on Jed's Mac Create Game's "Who opens" check (two `/names` calls) and the phone sign-up flow in `browsers.spec.ts` fail. On Postgres they pass; CI runs them.
- **`new Date()` in a client component breaks the prerender** under Cache Components. Read the clock with `useSyncExternalStore` (server snapshot: something clock-free) or in an effect.
- **Two players can share a surname and a number in one roster** (brothers across offense and defense). `playerIdentity` treats them as one, so never dedupe a single file's players by it.

More, with their history, in `docs/LEGACY_NOTES.md`.
- **CSS modules don't work here.** The Turbopack rule that runs Tailwind on every `*.css` file leaves a module's classes undefined, so the page renders blank. Use a plain stylesheet with prefixed class names (`components/landing/landing.css`, `lp-`).
- **`inline-block` is not `display: inline-block` here.** The spacing token `--spacing-block` makes Tailwind read it as `inline-size: var(--spacing-block)` (2.5rem), which squeezes text into a narrow column. Use `inline-flex`, `whitespace-nowrap` or a plain style instead.
- **The matcher's log has rows that look like new mentions and aren't** (Dec 5, the recap's counts). After a `retracted` or `wrong` row, a repeat it had suppressed is written again as a `match` on the very next row; and a number that narrows a shared name ("Williams… number ten") writes a second `match` row for the one player. Count from the log only through `lib/recap/tally.ts`, which handles both.
- **`npm run test:db` on the Mac's PGlite needs a fresh, empty throwaway for each file** (`PORT=55435 node ~/spotter-local-db/throwaway.mjs`, then one `npx vitest run --config vitest.db.config.mts test/db/<file>` with both database URLs on 55435): its `create database` is a no-op, so a second file finds the migrations already applied and fails.
