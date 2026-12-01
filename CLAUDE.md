@AGENTS.md

# StatCast (working name: Boothwise)

An announcer's spotting board that lives on screen: rosters and stats go in before the game, and a player's tile expands the moment the announcer says the name. It is a website used in a normal Chrome or Edge tab; there is no installable app. It is being rebuilt from a clean slate on `testrun2` for a mid-December 2026 launch.

## Where the build is

- **Dec 1: the clean slate.** Everything on `testrun2` was removed except the keep list Jed approved (`docs/BUILD_PROGRESS.md`): the voice engine and what it needs, its tests, the guard rails, every migration, and the spec and designs. Phases 1 to 7b of the Nov 30 rebuild are gone. The tag `mvp-testrun2-final` holds the whole old `testrun2` (`git show mvp-testrun2-final:<path>`).
- **`docs/BUILD_PROGRESS.md` says where the build is** and lists every decision Jed has made. Read it first, and update it in every PR.
- The new build's plan isn't written yet. Until Jed approves one, don't start feature work.

## Where the answers are

- **`docs/SPEC.md` is the source of truth, and it always wins** (Jed, Dec 1: "Listen to spec always"):
  - It wins on what the product does and on how it looks.
  - It wins over the design files, the handoff, `docs/LEGACY_NOTES.md`, the code kept from the old build, and the product choices written in this file.
  - Its images are in `docs/reference/`. The board examples it links to stay on Jed's Mac because they show real players' names (`docs/reference/boards/README.md`).
  - If a spec line would break a rule that does not bend or the Production Standard below, ask Jed before building it.
- **The older designs are `design/canvas/project/*.dc.html`**, with `docs/DESIGN_HANDOFF.md` saying how each screen behaves. Use them only where the spec is silent. The design files use a custom component format: read them and rebuild them as React components; never paste their markup in or run them. Where a design file and the handoff disagree, the design file wins on looks and the handoff on behavior. Tell Jed about every disagreement with the spec even though the spec wins.
- **If none of these answers a question, stop and ask Jed.** Don't decide.
- One pull request at a time into `testrun2`. Stop after each one and wait for Jed to merge it.
- `docs/LEGACY_NOTES.md` is the old CLAUDE.md, kept unchanged: how the old code got the way it is (cards, matching, booth partners, imports). It's history. Where it disagrees with the spec, the spec wins.

## The app today

- **Next.js 16.4 (App Router, TypeScript strict)** with Next's new-app defaults: Cache Components, partial prefetching, and Tailwind 4 through Turbopack's CSS loader (`next.config.ts`; no PostCSS config). Read the guide in `node_modules/next/dist/docs/` before using a Next API (AGENTS.md).
  - With Cache Components, `export const dynamic` is not allowed. A route that must answer every request calls `await connection()` from `next/server` (`app/api/health/route.ts`).
- **shadcn/ui** (`components.json`, style `base-nova`, on Base UI) puts components in `components/ui/`. Add them with `npx shadcn@latest add <name>`. Its `cn` helper is the `cn` package (shadcn's own), re-exported from `lib/utils.ts`.
- **Routes:** `/` (a placeholder), `/api/health` (Railway's health check; it pings the database), `/api/deepgram/token` and `/api/deepgram/check-keyterms`. They are signed-in routes: the server half of sign-in (`lib/server/auth.ts`, `session.ts`) is kept, but there are no sign-in screens yet.
- **Database:** plain SQL in `db/migrations/`, applied by `scripts/migrate.mjs` (`npm run db:migrate`, and `npm start` runs it before `next start`). The `pg` driver, through `lib/server/db.ts`.
- **Prettier** formats at 160 columns (`.prettierrc.json`). `.prettierignore` keeps it off the engine, which is held byte for byte, and off the design files, docs and migrations. `npm run format` writes; nothing runs it for you.
- **Railway** (`testrun2` environment): Railpack, build `npm run build`, start `npm run start`, health check `/api/health` (120 s), 0.5 vCPU and 500 MB. `lib/server/config.ts` refuses to start on Railway without `DATABASE_URL` (as `app_rw_login`, private host), both Google client IDs, `RESEND_API_KEY`, `EMAIL_FROM` and an https `APP_URL`.
- The desktop app's Browser pane starts `npm run dev` on port 3000 from `.claude/launch.json`.

## Checks

```bash
npm run check      # next typegen, tsc, eslint
npm test           # vitest
npm run build
npm run test:db    # against a real Postgres (see Local database)
npm run test:e2e   # Playwright, Chromium with a fake mic (e2e/fixtures/README.md)
```

A PR is done only when all five pass, the `reviewer` agent finds no gaps against the spec, and every changed screen has a screenshot attached. A change to `lib/matching`, `lib/deepgram`, `lib/audio` or `public/pcm-capture-worklet.js` also changes `test/fixtures/g1-v3.sha256` (G1), and those folders are not to be changed at all without Jed's say-so.

`test/parked/` holds nine engine tests that went through code the clean slate removed (the game builder, the old board and mic screens). They aren't run. Rewrite each against the new build when what it needs exists again, and move it back into `test/` (`test/parked/README.md`).

## Branches (SPEC section 12)

- The repo has exactly three branches: `main`, `v1` and `testrun2`, plus short-lived work branches that are deleted once merged.
- `v1` is a frozen copy of the old `main` (Nov 29, `2697185`). Never change it.
- `testrun2` is where this version is built. Work happens on short branches off `testrun2`, with a pull request into `testrun2`. Never open one into `main`.
- At launch, `testrun2` merges into `main`.
- Merge commits, not squashes. Railway's `testrun2` environment deploys `testrun2`; production deploys `main`.
- A full backup of every branch as of Nov 29 is `~/spotter-all-branches-2026-11-29.bundle` on Jed's Mac (never on GitHub). The old `testrun2` as of Dec 1 is the tag `mvp-testrun2-final`.

## Rules that do not bend

These hold for the new build even where the code they name is gone. The files named in brackets are at `mvp-testrun2-final` until the rebuild adds them back.

- **The live path stays synchronous.** Mic, then Deepgram, then the matcher in the browser, then the screen. The function that handles Deepgram results and everything in `SpotterEngine.process` must not gain an `await`, a fetch or a storage call. Everything a game needs is built before the mic turns on. Opening a box is a direct DOM write, not a React render: every box is drawn hidden before the mic turns on, and the code that opens one only flips `hidden` and `data-` attributes (the old board: `components/board/boardWriter.ts`). `test/parked/cardPathIsolation.test.ts` comes back to hold this for the new board.
- **The matcher is untouched.** Never edit `lib/matching/matcher.ts` scoring or thresholds; import its functions. Numbers have their own knobs in the TUNING blocks of `lib/matching/numbers.ts` and `resolveJersey.ts`. A PreToolUse hook (`.claude/hooks/protect-ported.mjs`) refuses edits under `lib/matching/`, `lib/deepgram/` and `lib/audio/`.
- **A bare number never fires.** A number reaches the screen only with a cue beside it: "number", a surname, or a team. Scores, clocks, downs and stats are vetoes in `numbers.ts`.
- **Keys stay server side.** `DEEPGRAM_API_KEY`, `OPENROUTER_API_KEY`, `RESEND_API_KEY` and the database URLs are read only in server code. The browser gets only a short-lived Deepgram token, and only `NEXT_PUBLIC_*` values reach it. `.env.example` lists every variable.
- **AI calls go only to providers that keep nothing.** Every OpenRouter request sends `provider: { zdr: true, data_collection: "deny", require_parameters: true }` (`lib/ai/openrouter.ts`). Rosters name minors. Never relax it, and send no `temperature`.
- **Never store an uploaded file.** No disk, no object storage, no logging of file contents or extracted text. Parse in memory and drop it. Errors and events carry codes and counts, never roster content.
- **The browser game log stays in the browser**, except through the user's own Download and the scrubbed shared copy (`lib/log/scrub.ts`). The shared copy is opt-in and off by default (migration 0034): never add anything that turns it on without the announcer asking. It keeps last names and takes out first names and schools, and the privacy policy must say exactly that. Audio is never kept, and goes nowhere but Deepgram's live stream.
- **Analytics carry codes and counts only:** never player names, jersey numbers, heard words, transcripts or file contents. A string prop survives only if its value is declared in `ENUM_PROPS` (`lib/analytics/events.ts`).
- **Schema changes are SQL files in `db/migrations/` only**, numbered after the last one, applied by `scripts/migrate.mjs` on deploy. Never edit an old migration or change a production schema by hand. Keep `users` and `sessions`, and drop no old table until a week after launch, so `v1` can still run. Use the `new-migration` skill.
  - **`app_events_name_check` is `NOT VALID`** (0033): production keeps old `stats.*` rows from the removed live stats. Any future migration that changes it must also add it back `NOT VALID`, or it fails on those rows. It must equal the app's list of event names exactly, and a test must compare them.
  - There is no `0032`: the number went to a `0032_signup_source.sql` from commits reset away on Nov 29. testrun2's database had applied it until its Dec 1 wipe, and `main` never had it. Don't reuse the number.
- **Secrets live in Railway's variables and in `.env.local`.** Never commit an env file, and never read one, by any tool: `.env.example` is the only one that may be opened. Never ask anyone to paste a key into a session.
- **Live stats from the announcer's voice is gone for good** (SPEC section 13). Live stats will only ever come from an official feed.
- **Verify before claiming.** A feature is not done because it typechecks. Run it, look at it, and say plainly what you did not verify.

## Production Standard

This project follows the class Production Standard (the `production-standard` skill).

- Before finishing any change that touches auth, the database or migrations, API routes, rendering of user content, uploads, env vars, or deploy/CI config, run the `production-standard` skill and fix any Critical/High finding it reports.
- Known gaps and their status live in `docs/SECURITY-GAPS.md`. Update it when you fix or find one.
- **Identity comes from the session, never the request body.** Every query that takes an id from the request also filters by the signed-in owner, and a foreign id is a 404. Owner data goes only through owner-scoped repos (the old ones were `lib/server/repo/`), which take the owner's id first.
- **Sign-in is Google or an emailed sign-in link** (SPEC: "a one-time link we email them, so there is no password to forget"). Google accounts are found by Google's `sub`, never by email alone; an email joins a Google identity to another account only when Google has verified that email. Emailed links are stored as SHA-256 only and work once. The old build's passwords (scrypt, the five-try lockout of migration 0036, reset links) are at `mvp-testrun2-final`; they are not part of the new build. How long a sign-in link lasts is Jed's to decide. `requireVerifiedUser()` in `lib/server/auth.ts` still guards everything that spends money.
- **Sign-in never says who has an account.** An unknown address and a known one get the same answer, and asking for a link answers the same either way. Never add a message, a status code or a timing that tells the two apart.
- **Emailed links land on `/auth/verify` and `/reset-password`**, which must not move when sign-in is rebuilt: links already sent point there. An email address never goes in a URL.

## Local database

There is no staging; CI and a local run are the test.

- **Jed's Mac (no Docker): a persistent PGlite** in `~/spotter-local-db/`, outside the repo (Dec 1).
  - Start it with `node ~/spotter-local-db/serve.mjs` before `npm run dev` or `npm run test:e2e`. It serves `127.0.0.1:55434` and keeps its data in `~/spotter-local-db/data`.
  - `.env.local` points `DATABASE_URL` and `MIGRATION_DATABASE_URL` at `postgresql://postgres:postgres@localhost:55434/postgres`, which holds no secret.
  - To wipe it: stop it, delete `data`, start it again, then `npm run db:migrate`.
  - Migrate applies every migration, then stops at the app role step ("tuple concurrently deleted", a PGlite quirk).
  - PGlite holds one database only, so it can't run `scripts/check-app-role.mjs` or `test/db/draftMigration.test.ts`. CI's Postgres 18 job runs both.
- **A session's own throwaway database:** an in-memory PGlite (`npm i @electric-sql/pglite@0.3 @electric-sql/pglite-socket@0.0.22` in a scratch folder, served with `new PGLiteSocketServer({ db: await PGlite.create(), port, host: "127.0.0.1", maxConnections: 20 })`). Use a port other than 55434, which may be Jed's, and pass both database URLs on the command line.
- **Docker:** `docker run -d --name spotter-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=spotter -p 55432:5432 postgres:18`, then `MIGRATION_DATABASE_URL=postgresql://postgres:postgres@localhost:55432/spotter APP_DB_PASSWORD=local npm run db:migrate`, and `DATABASE_URL=postgresql://app_rw_login:local@localhost:55432/spotter` for `test:db`, `dev` and `test:e2e`.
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

## Claude Code setup (`.claude/`)

- `settings.json`: env files are denied to Read. The Stop hook runs `npm run typecheck && npm run lint` (full tests stay in the checks above and CI). The PreToolUse hook `.claude/hooks/protect-ported.mjs` refuses edits under `lib/matching/`, `lib/deepgram/` and `lib/audio/`.
- `agents/reviewer.md`: a read-only reviewer that compares a diff against `docs/SPEC.md`, `docs/DESIGN_HANDOFF.md` and the design files. Run it before calling a PR done.
- `skills/new-migration/`: the steps for a new table.
- `launch.json`: the dev server for the desktop app's Browser pane.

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
- **Football's F3 "Number order" still has an offense and a defense**, so it still flips possession. Only a roster with too few positions falls back to one list with nothing to flip.
- **A screen-reader-only label inside a scrolling table can widen the whole page**: an absolutely placed element escapes a scroll box that isn't positioned. Give the scroll box `relative`.
- **The database's `current_date` is UTC, the browser's "today" is local.** Test data with dates must be made in local time (`e2e/session.ts` `localDay`).
- **Port 55433 may already hold another session's PGlite.** Start your own on another port and pass both database URLs on the command line.
- **Prettier must never touch the engine.** A reformatted `lib/matching/` file fails G1. `.prettierignore` keeps Prettier off it; keep those lines there.
- **Two players can share a surname and a number in one roster** (brothers across offense and defense). `playerIdentity` treats them as one, so never dedupe a single file's players by it.

More, with their history, in `docs/LEGACY_NOTES.md`.
