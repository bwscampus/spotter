# Decisions

Technical decisions, newest last, one line each with the reason. Add a line for every technical choice you make on Jed's behalf (the simplest industry-standard option). Jed's product answers live in `docs/BUILD_PROGRESS.md`; the spec always wins over both.

- 2026-12-01: The rebuild starts from a clean slate on `testrun2`, keeping only the approved keep list; the old branch is at the tag `mvp-testrun2-final`. Why: Jed asked for a rebuild from scratch, and the tag means nothing is lost.
- 2026-12-01: Next.js 16.4.6 with `create-next-app`'s defaults: App Router, strict TypeScript, Cache Components, partial prefetching, Tailwind 4 through Turbopack. Why: the framework's own starting point is the most standard choice.
- 2026-12-01: A route that must answer every request calls `await connection()`. Why: Cache Components doesn't allow `export const dynamic`, and Next's docs give `connection()` as the replacement.
- 2026-12-01: shadcn/ui (style `base-nova`, on Base UI) for components, with shadcn's `cn` package; the shadcn CLI is a dev dependency. Why: shadcn was requested; keeping the CLI out of shipped packages keeps `npm audit --omit=dev` clean.
- 2026-12-01: Prettier at 160 columns, never on the engine, migrations, design files, docs or Markdown. Why: the code was written about 160 wide, and the engine is held byte for byte by G1.
- 2026-12-01: Plain SQL migrations run by the existing `scripts/migrate.mjs` (`npm run db:migrate`, and `npm start` before `next start`). Why: production's database already has these migrations, and Railway's start command runs them.
- 2026-12-01: The cleanup timer (`lib/server/housekeeping.ts`) calls the database's own cleanup functions, plus one delete of old wrong-password counts. Why: the privacy policy promises shared game logs are deleted after their keep date, and the old code that did it was removed.
- 2026-12-01: Nine engine tests that went through removed code are parked in `test/parked/`, not deleted. Why: they're kept on the approved list and get rewritten when their code comes back.
- 2026-12-01: CI's browser-test job runs on every push without a Deepgram key, and a failure fails the run. Why: the smoke tests need no key, so there was no reason to skip them.
- 2026-12-01: Local dev uses a persistent PGlite in `~/spotter-local-db` on port 55434. Why: Jed's Mac has no Docker, and Jed chose not to use spotter-dev.
- 2026-12-01: testrun2's database is reached by `railway ssh` into the app, never a public proxy. Why: the database has no public address, and the secrets then stay inside Railway.
- 2026-12-01: Photos of real spotting boards stay out of git (`docs/reference/boards/` is ignored except its README). Why: the repo is public and the boards name minors.
- 2026-12-01: One review subagent, `spec-reviewer`, checks a branch against `docs/SPEC.md` and `docs/TECH_RULES.md`; it replaces the old `reviewer`. Why: one reviewer, checking against the two documents that win.
- 2026-12-01: A PostToolUse hook runs Prettier on every file Claude edits, and the Stop hook runs `npm run check`. Why: Jed asked for both; Prettier respects `.prettierignore`, so the engine is still never touched.
- 2026-12-01: CLAUDE.md stays under 80 lines; setup notes, database notes and known traps move to `docs/DEV_NOTES.md`. Why: Jed asked for a short CLAUDE.md. Its rules went to `docs/TECH_RULES.md` and its notes to `docs/DEV_NOTES.md`; the only things left out are details of files the clean slate removed (`lib/server/repo/`, `ENUM_PROPS`).
- 2026-12-01: CI is one job named `ci`, running every step in order (install, audit, check, test, migrate twice and the role check, test:db on a Postgres 18 service, build, test:e2e). Jed approved keeping the audit, the double migration and the role check. Why: Jed asked for one job; one job means one required check and one place to read a failure.
- 2026-12-01: The `main` ruleset requires `ci` instead of `check` and `db`, changed after `ci` passed (Jed's OK). Why: the old job names no longer exist, so the launch merge into `main` would have waited forever.
- 2026-12-01: CI cancels a pull request's run when a newer push replaces it, but never a run on `testrun2` or `main`, and uploads the Playwright report when the job fails. Why: standard GitHub Actions practice; Railway deploys a commit only after its run passes, and a failed browser test can be read.
- 2026-12-01: CI passes the repository's `DEEPGRAM_API_KEY` secret to the job. Why: the recorded-call browser tests need it (TECH_RULES rule 10); it stays server side, and fork pull requests get none.
