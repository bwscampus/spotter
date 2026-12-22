# Launch checklist

Item 8 of Jed's Dec 5 brief: every technical rule, every open security gap, and every spec section, each marked **Done** (with where), **This PR** (the launch-ready PR, `feat/launch-ready`), or **Open** (with who). Written Dec 6 by Claude (Jed delegated the calls). Update it as rows close; launch is when no row says Open for "before launch".

## Checks run for the launch-ready PR

| Check | Result |
|---|---|
| `npm run check` (route types, TypeScript, ESLint) | Passes |
| `npm test` (Vitest) | Passes. `test/uploadRoute.test.ts` also prints two unhandled `ERR_INVALID_STATE` errors from Node 26's body reader; they appear on `testrun2` without this branch too |
| `npm run test:db`, each file on a fresh database | 18 files pass |
| `npm run build` | Passes |
| `npm run test:e2e` | See the PR: the full run's result is recorded there |
| `npm audit` (all dependencies) | 0 vulnerabilities (OPS-2's `braces` is gone) |
| `scripts/check-app-role.mjs` | Needs real Postgres; CI's `ci` job runs it (no Docker on Jed's Mac) |
| `/code-review`, `security-review`, `spec-reviewer` (whole spec) | Run on the PR; findings and fixes in its comments |

## Technical rules (`docs/TECH_RULES.md`)

| Rule | Status | How it's held |
|---|---|---|
| 1. Live board path is synchronous | Done | `test/cardPathIsolation.test.ts`, which now also proves analytics can't be reached from the voice path and the live screen calls no `track()` |
| 2. No animation on the live board | Done | Phase 5 tests; nothing in this PR touches the board |
| 3. Files in memory only; audio only to Deepgram | Done | Upload engine (Phase 3); Privacy now says so |
| 4. Analytics codes and counts only | This PR | Each event's props are an allow-list (`lib/analytics/events.ts`, `test/analyticsEvents.test.ts`); error log lines carry no message (`lib/errorLine.ts`, `test/errorLine.test.ts`) |
| 5. AI only with zero retention | Done | `lib/ai/` sends `zdr: true` on every call (Phase 3) |
| 6. Keys on the server | Done | No `NEXT_PUBLIC_` secret; `.env.example` lists every name |
| 7. Owner-scoped queries | Done, plus this PR | New repos take the owner first (`feedback.ts`, `account.ts`); `/admin`'s cross-account reads run only behind `is_admin` (`lib/server/repo/admin.ts`) |
| 8. Wake lock during a live game | Done | `lib/audio/useWakeLock.ts` |
| 9. Matcher untouched | Done | Engine files pinned by hash (`test/g1Ported.test.ts`) |
| 10. Fake-mic tests with made-up names | Done | `e2e/voice.spec.ts` |

## Security gaps still open (`docs/SECURITY-GAPS.md`)

| Gap | Sev | Status before launch |
|---|---|---|
| PRIV-1, a lawyer reads Privacy and Terms | High before outside users | **Open: Jed.** The pages say what the code does, but no lawyer has read them |
| DB-6, production runs as `app_rw_login` | High | Done (Dec 7): production's `DATABASE_URL` is `app_rw_login` on the private host; the app refuses to start otherwise |
| OPS-6, error tracking and uptime | Medium | Error lines: **This PR**. Health monitor: **Open, after launch** (Railway's monitors watch metrics, not a web address, so it needs another service) |
| DB-5 / OPS-7, backups and restore | Medium | Restore steps: **This PR** (DEV_NOTES). Daily backups: done (Dec 7, daily only): Privacy promises deleted data leaves backups within 7 days, which holds only with daily backups and nothing longer |
| OPS, Google origin on testrun2 | Medium | **Open: Jed** (Google Cloud Console). Production's own redirect URI: done (Dec 7) |
| testrun2's Resend key refused (401) | Medium | **Open: Jed** (testrun2 only). Production's key works (tested Dec 7) |
| API-4, CSP `'unsafe-inline'` | Low | Accepted Dec 6 (Next's nonces need fully dynamic pages) |
| API-6, `/api/events` and `/api/contact` are public | Low | Accepted: same-origin, in-memory limits, database caps, nothing stored by Contact |
| AUTH-3, in-memory limits per replica | Low | Accepted while there is one replica |
| AUTH, Delete my account needs no fresh sign-in | Low | Accepted: signed in, same origin, typed DELETE |
| DB-6 / RLS, no row-level security | Low | Accepted for v1 (owner scoping in the queries, composite keys) |
| `main`'s ruleset requires `check` and `db` | Blocks the launch merge | Done (Dec 7): CI also runs jobs named `check` and `db`, so no admin is needed |

## The spec (`docs/SPEC.md`)

| Section | Status |
|---|---|
| Landing page | Done (PR "Landing page"); visitor events this PR |
| Bottom bar | Pages: done. Social media links: hidden until Jed sends them (Jed, Dec 6; `test/micGate.test.ts` checks nothing is drawn). The year line waits for incorporation |
| Sign-In Screen | Done (Phase 2) |
| User Onboarding | Done (screens 1 to 3, and the practice step before screen 3: `feat/everything-works`, Dec 6) |
| Home | Done (Phase 4) |
| Scheduled Games | Done (Phase 4, items 3 and 4). The Test board is the real board with the mic, nothing counted, Done testing and (on game day) Start game (`feat/everything-works`, Dec 6) |
| Teams and the team page | Done (Phase 3) |
| Create Game | Done (Phase 4, storylines) |
| Top-right profile | Done (Phase 4); Account and Delete my account this PR |
| Live Screen | Done (Phase 5); the screen before the mic prompt and the blocked-mic help (`feat/everything-works`, Dec 6) |
| Post-Game Screen | Done (item 1); the optional "hard" question; the game log CSVs (`feat/everything-works`, Dec 6) |
| Booth Partner Invite | Done (item 3) |
| Emails | Done (item 2); production needs `RESEND_API_KEY`, `EMAIL_REPLY_TO`, `MAILING_ADDRESS` |
| Print and Sharing | Done (item 4); the footer switch for Pro and free-forever this PR |
| Pricing and payments | This PR: plan fields, the first 12 free forever, the check at Start game with charging off. Stripe: later, when Jed sets prices (SPEC: "confirm these numbers"). Before `CHARGING` goes on, the check must run only when a draft goes live: as written it would also refuse reopening a live game and a test board (`app/(app)/games/start/actions.ts`) |
| Upload your own template | Done: several, named, free, team colors always (Jed, Dec 6 and 7; `feat/everything-works`, `feat/your-sheet-and-onboarding`) |
| Usage Analytics | This PR (26 events, `/admin`, the one-tap questions) |
| Avoid list | Held: no fake counts, timers or scarcity; the mic is asked for only on Turn on mic; no contacts; phones get a handoff, not a wall; Privacy promises only what the code does |
| General fixes from MVP | Tiles don't overlap: done (Phase 5 layout tests). Short, clear text: held screen by screen. No "HS" or "High School" in a team name: done (`cleanTeamName`, `lib/firstBoard.ts`, used by the upload reader and onboarding) |

## Things only Jed can do

1. Have a lawyer read Privacy and Terms (PRIV-1).
2. Set `EMAIL_REPLY_TO`, `MAILING_ADDRESS` and `ADMIN_EMAILS` on production. The other keys were there already and were tested Dec 7.
3. Call a practice game in Safari on a Mac (nothing here can drive Safari), and try the blocked-mic help there.
4. Type YES for the production wipe, then merge the launch PR.
5. Set `DAILY_SIGNUPS_TO` on production (the daily sign-up email, Dec 14).
6. Add the `game-emails-production` cron service on production (every 10 minutes; DEV_NOTES, Launch day).
