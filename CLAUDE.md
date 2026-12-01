@AGENTS.md

# StatCast (working name: Boothwise)

An announcer's spotting board that lives on screen: rosters and stats go in before the game, and a player's tile expands the moment the announcer says the name. It is a website used in a normal Chrome or Edge tab; there is no installable app. This repo is being rebuilt on `testrun2` for a mid-December 2026 launch.

## Where the answers are

- **`docs/SPEC.md` is the source of truth** for what the product does.
- **The approved designs are `design/canvas/project/*.dc.html`**, with `docs/DESIGN_HANDOFF.md` saying how each screen behaves. The design files use a custom component format: read them and rebuild them as small React components with Tailwind; never paste their markup in or run them. Where a design file and the handoff disagree, the design file wins on looks and the handoff on behavior. Where either disagrees with the spec about what something does, the spec wins. Tell Jed about every disagreement.
- **`docs/BUILD_PROGRESS.md` says where the build is**: the 10 phases, what each creates and deletes, the old routes that redirect, and every decision Jed has made. Read it first, and update it in every PR.
- **If none of these answers a question, stop and ask Jed.** Don't decide.
- The build is one pull request per phase. Stop after each one and wait for Jed to merge it and say "next".
- `docs/legacy/` holds the old look's rules (`UI_STYLE.md`, `CARD_SPEC.md`). They apply only to old screens that haven't been replaced yet.
- `docs/LEGACY_NOTES.md` is the old CLAUDE.md, kept unchanged: how today's code got the way it is (cards, matching, booth partners, imports). It's history. Where it disagrees with the spec, the spec wins.

## Checks

```bash
npm run check      # typecheck, lint, vitest
npm run build
npm run test:db    # against a real Postgres (see Local database)
npm run test:e2e   # Playwright, Chromium with a fake mic (e2e/README in e2e/fixtures/)
```

A PR is done only when all four pass, the `reviewer` agent finds no gaps against the spec, and every changed screen has a screenshot attached. A change to `lib/matching`, `lib/deepgram`, `lib/audio` or `public/pcm-capture-worklet.js` also changes `test/fixtures/g1-v3.sha256` (G1), and those folders are not to be changed at all without Jed's say-so.

## Branches (SPEC section 12)

- The repo has exactly three branches: `main`, `v1` and `testrun2`, plus short-lived work branches that are deleted once merged.
- `v1` is a frozen copy of the old `main` (Nov 29, `2697185`). Never change it.
- `testrun2` is where this version is built. Work happens on short branches off `testrun2`, with a pull request into `testrun2`. Never open one into `main`.
- At launch, `testrun2` merges into `main`.
- Merge commits, not squashes. Railway's `testrun2` environment deploys `testrun2`; production deploys `main`.
- A full backup of every branch as of Nov 29 is `~/spotter-all-branches-2026-11-29.bundle` on Jed's Mac (never on GitHub).

## Rules that do not bend

- **The live path stays synchronous.** Mic, then Deepgram, then the matcher in the browser, then the screen. The function that handles Deepgram results and everything in `SpotterEngine.process` must not gain an `await`, a fetch or a storage call. Everything a game needs is built before the mic turns on. Opening a box is a direct DOM write, not a React render: every box is drawn hidden before the mic turns on (`components/board/GameBoard.tsx`) and `components/board/boardWriter.ts` only flips `hidden` and `data-` attributes. `test/cardPathIsolation.test.ts` holds this.
- **The matcher is untouched.** Never edit `lib/matching/matcher.ts` scoring or thresholds; import its functions. Numbers have their own knobs in the TUNING blocks of `lib/matching/numbers.ts` and `resolveJersey.ts`. A PreToolUse hook refuses edits under `lib/matching/`, `lib/deepgram/` and `lib/audio/`.
- **A bare number never fires.** A number reaches the screen only with a cue beside it: "number", a surname, or a team. Scores, clocks, downs and stats are vetoes in `numbers.ts`.
- **Keys stay server side.** `DEEPGRAM_API_KEY`, `OPENROUTER_API_KEY`, `RESEND_API_KEY` and the database URLs are read only in server code. The browser gets only a short-lived Deepgram token, and only `NEXT_PUBLIC_*` values reach it.
- **AI calls go only to providers that keep nothing.** Every OpenRouter request sends `provider: { zdr: true, data_collection: "deny", require_parameters: true }` (`lib/ai/openrouter.ts`). Rosters name minors. Never relax it, and send no `temperature`.
- **Never store an uploaded file.** No disk, no object storage, no logging of file contents or extracted text. Parse in memory and drop it. Errors and events carry codes and counts, never roster content.
- **The browser game log stays in the browser**, except through the user's own Download and the scrubbed shared copy (`lib/log/scrub.ts`). The shared copy is opt-in and off by default (migration 0034): never add anything that turns it on without the announcer asking. It keeps last names and takes out first names and schools, and the privacy policy says exactly that. Audio is never kept, and goes nowhere but Deepgram's live stream.
- **Analytics carry codes and counts only:** never player names, jersey numbers, heard words, transcripts or file contents. A string prop survives only if its value is declared in `ENUM_PROPS` (`lib/analytics/events.ts`).
- **Schema changes are SQL files in `db/migrations/` only**, numbered after the last one, applied by `scripts/migrate.mjs` on deploy. Never edit an old migration or change a production schema by hand. Keep `users` and `sessions`, and drop no old table until a week after launch, so `v1` can still run. Use the `new-migration` skill.
  - **`app_events_name_check` is `NOT VALID`** (0033): production keeps old `stats.*` rows from the removed live stats. Any future migration that changes it must also add it back `NOT VALID`, or it fails on those rows. It must equal `EVENT_NAMES` exactly; a test compares them.
  - There is no `0032` here: testrun2's database applied a `0032_signup_source.sql` from commits reset away on Nov 29.
- **Secrets live in Railway's variables and in `.env.local`.** Never commit an env file, and never read one, by any tool: `.env.example` is the only one that may be opened. Never ask anyone to paste a key into a session.
- **Live stats from the announcer's voice is gone for good** (SPEC section 13). Live stats will only ever come from an official feed.
- **Verify before claiming.** A feature is not done because it typechecks. Run it, look at it, and say plainly what you did not verify.

## Production Standard

This project follows the class Production Standard (the `production-standard` skill).

- Before finishing any change that touches auth, the database or migrations, API routes, rendering of user content, uploads, env vars, or deploy/CI config, run the `production-standard` skill and fix any Critical/High finding it reports.
- Known gaps and their status live in `docs/SECURITY-GAPS.md`. Update it when you fix or find one.
- **Identity comes from the session, never the request body.** Every query that takes an id from the request also filters by the signed-in owner, and a foreign id is a 404. Owner data goes only through the owner-scoped repos in `lib/server/repo/`, which take the owner's id first.
- **Sign-in is Google or email and password.** Google accounts are found by Google's `sub`, never by email alone; an email joins a Google identity to a password account only when Google has verified that email. Passwords are scrypt (`lib/server/password.ts`), emailed links are stored as SHA-256 only, and an email and password account must open its confirmation link before anything that spends money (`requireVerifiedUser()`).
- **Sign-in never says who has an account.** A wrong password, an unknown address and a Google-only account get the same answer; sign-up and "forgot password" answer the same either way. Five wrong tries pause password sign-in for that address for 15 minutes (`lib/server/lockout.ts`), counted by a hash of the address whether or not it has an account. Never add a message, a status code or a timing that tells the two apart. New passwords need 10 characters; reset links last 30 minutes and confirmation links 24 hours. The screens' words for these come from the same numbers, and `test/authScreens.test.ts` holds them together.
- **The sign-in screens are `/sign-in`, `/sign-up`, `/forgot-password` and `/check-email`** (`components/auth/`, one `AuthCard`). Emailed links land on `/auth/verify` and `/reset-password`, which never move. `/login` only forwards. An email address never goes in a URL: "Check your email" reads it from the tab's own storage (`lib/auth/checkEmail.ts`).

## Local database

There is no staging; CI and a local run are the test. Either:

- **Docker:** `docker run -d --name spotter-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=spotter -p 55432:5432 postgres:18`, then `MIGRATION_DATABASE_URL=postgresql://postgres:postgres@localhost:55432/spotter APP_DB_PASSWORD=local npm run migrate`, and `DATABASE_URL=postgresql://app_rw_login:local@localhost:55432/spotter` for `test:db`, `dev` and `test:e2e`.
- **No Docker (Jed's Mac): PGlite**, an in-memory Postgres, installed outside the repo (`npm i @electric-sql/pglite@0.3 @electric-sql/pglite-socket@0.0.22` in a scratch folder) and served with `new PGLiteSocketServer({ db: await PGlite.create(), port: 55433, host: "127.0.0.1", maxConnections: 20 })`. Then `MIGRATION_DATABASE_URL=postgresql://postgres:postgres@localhost:55433/postgres APP_DB_PASSWORD=local npm run migrate` applies every migration and stops at the app role step ("tuple concurrently deleted", a PGlite quirk), and `DATABASE_URL` set to the same superuser URL runs `test:db`, `dev` and `test:e2e`. It can't run `scripts/check-app-role.mjs` or `test/db/draftMigration.test.ts` (one database only); CI's Postgres 18 job runs both.
- A Railway project `spotter-dev` exists, but its Postgres presents a self-signed certificate, which `scripts/ssl.mjs` refuses, and it has no `DATABASE_PUBLIC_URL`. Don't use it without asking Jed.

`npm run test:db` makes throwaway databases as the owner, so set `MIGRATION_DATABASE_URL` too.

## The new look (build phase 1 on)

- New screens use only the `sb-` tokens in `app/globals.css` and the shared components in `components/ds/` and `components/layout/`, inside one `.sb` wrapper (`AppPage` or `SitePage`). No raw hex in a component, except a team's own colour, which is data.
- Real `button`, `a`, `input` and `label` elements; contrast 4.5:1 or better; everything clickable at least 44px tall; motion 150 to 250 ms, off with reduced motion. `test/designSystem.test.ts` and `e2e/components.spec.ts` hold these.
- Nothing inside the live board ever animates, and nothing on it is smaller than 18px. `e2e/board.spec.ts` holds both.
- The live board is `/games/[id]/live`; `/setup/try` is the same board with the made-up practice game (`lib/practice/`), which keeps no log and counts nothing. Keys: X closes the newest box, 2 the second newest, 3 the oldest, Tab flips possession (`lib/keys.ts`).
- `/dev/components` (admins only) shows every shared component. Add a new one there when you make it.
- The public website is `components/site/` inside `SitePage`. Its words are promises: every claim about audio, files or the game log must be true in the code, and `test/site.test.ts` holds the ones made so far. The legal pages' words are in `components/site/legal/`; change them in the same PR as the code they describe.
- The website's demo board uses the browser's own speech recognition (`lib/demo/webSpeech.ts`) and the real matcher. It must never import the Deepgram stream, the mic hook, storage, analytics or any `/api/` route.
- Setup is `/setup/about`, `/template`, `/try` and `/done` (`components/setup/`, rules in `lib/setup/choices.ts`). A new account is sent there once (`lib/server/pageUser.ts`). What it saves lives on `users` (migration 0037) and goes through `PATCH /api/me/profile`, which takes four keys and nothing else.
- The practice game is made-up teams in football or basketball (`lib/practice/`). `SampleBoard` (`components/setup/`) is the real board as an `inert` picture; inside it `--board-target: 0px` lets buttons keep the picture's scale. Nowhere else may a board button be under 44px.
- Home (`/home`) is a checklist until the account calls its first game, then the next game and the rest (`components/home/`, rules in `lib/home/home.ts`). Its Start makes the game in this browser and opens the mic check.
- Teams are `/teams` and `/teams/[id]` with Roster, Stats, Schedule and Games tabs as `?tab=` (`components/teams/`, rules in `lib/teams/`). A pronunciation typed on the Roster tab saves through `PATCH /api/rosters/[id]/players/[playerId]`, which takes one key.
- Adding or updating a team is the four-step upload at `/teams/new` and `/teams/[id]/upload` (`components/teams/upload/`, rules in `lib/upload/`). Every file is read before anything is saved: the stats and schedule readers take the team being uploaded (`lib/upload/sentTeam.ts`), and the browser tests answer the three reading routes with made-up replies (`e2e/uploadFakes.ts`), never the AI reader. `test/upload.test.ts` fails if the upload gains a file write or a log line that could carry content.
- Screenshots for a PR: `SCREENSHOTS=phase-N npm run test:e2e -- screenshots` (`e2e/screenshots.spec.ts`).

## Claude Code setup (`.claude/`)

- `settings.json`: env files are denied to Read. The Stop hook runs `npm run typecheck && npm run lint` (full tests stay in the checks above and CI). The PreToolUse hook `.claude/hooks/protect-ported.sh` refuses edits under `lib/matching/`, `lib/deepgram/` and `lib/audio/`.
- `agents/reviewer.md`: a read-only reviewer that compares a diff against `docs/SPEC.md`, `docs/DESIGN_HANDOFF.md` and the design files. Run it before calling a PR done.
- `skills/new-migration/`: the steps for a new table.

## Traps this project has already fallen into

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
- **The repo has no Prettier config**, so `npx prettier` wraps at 80 columns. The code is written about 160 wide: pass `--print-width 160`, or don't run it.
- **Two players can share a surname and a number in one roster** (brothers across offense and defense). `playerIdentity` treats them as one, so never dedupe a single file's players by it.

More, with their history, in `docs/LEGACY_NOTES.md`.
