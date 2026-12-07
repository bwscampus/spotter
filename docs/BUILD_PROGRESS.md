# Build progress: the StatCast rebuild on `testrun2`

## Where we are

| Step | Status |
|---|---|
| Nov 30 plan, phases 1 to 7b | Merged (PRs #62 to #70), then replaced by the clean slate. All of it is at the tag `mvp-testrun2-final` (`3fa8cda`) |
| Clean slate | Merged (PR #71, Dec 1): everything but the keep list removed; a fresh Next.js 16 app with Tailwind, shadcn/ui, Vitest, Playwright, ESLint and Prettier |
| testrun2's database | Wiped Dec 1 on Jed's YES: `admin` and `public` dropped, all 35 migrations re-applied, 0 accounts. Production untouched |
| Local database | A persistent PGlite on Jed's Mac (CLAUDE.md, Local database); spotter-dev not used (Jed, Dec 1) |
| The spec | Replaced Dec 1 (PR "Add the spec") by Jed's "Announcing Website Vision" doc and its research report. Its images are in `docs/reference/`; the board photo stays on Jed's Mac (real players' names) |
| Rules and workflow | Merged (PR #74, Dec 1): `docs/TECH_RULES.md`, `docs/DECISIONS.md`, `docs/DEV_NOTES.md`, a short CLAUDE.md with Jed's seven-step routine, Prettier and check hooks, and the `spec-reviewer` agent |
| CI | Merged (PR #75, Dec 1): `.github/workflows/ci.yml` with one `ci` job, a pull request template. `main`'s ruleset still requires `check` and `db`, which no longer run. Neither Jed nor this Mac has admin access to change it, so before the launch merge into `main` an admin of the bwscampus organization has to switch it to `ci` |
| Design system | In review (PR "Design system"): Jed picked direction A, "Clear booth" (Booth · Azure, Albert Sans light, glass), made more digestible with a shorter game panel. Tokens, Night booth, type scale, spacing, glass, motion presets and components; `/dev/styleguide` and a sample Home at `/dev/styleguide/home` |
| Phase 2, app shell | Merged (PR #77): the header (name, Home/Teams/Games with the current one underlined, Create game, profile button) and the one-line bottom bar, on Home, Teams, Games, Privacy, Terms, Contact and About, all empty "Coming soon." pages. The landing page has the bottom bar only |
| Phase 2, sign-in | Merged (PR #78): Better Auth with Google and an emailed link, the Sign-In screen, the gate on Home/Teams/Games with a return to the page asked for, the account window with Sign out, and migration 0039 |
| Phase 2, browser check and phones | Merged (PR #79): Chrome/Edge/Chromium in, Safari in and flagged for the mic check (0040), Firefox and others see "Use Chrome or Edge", phones and tablets sign up and are sent on to the laptop; hover states, a thinner bottom bar |
| Phase 2, onboarding screen 1 | Merged (PR #80): `/welcome`, a laptop's first stop after a new account's sign-in: the name line, sports as pills (five solid, the coming-soon ones dotted, Other with a text line), PA/Play-by-play/Color, Continue and Not now. The booth-partner version asks only the name. Migration 0041 widens the sports and announcer lists |
| Phase 2, onboarding screen 2 | In review (PR "Onboarding screen 2"): `/welcome/how-heard`, after screen 1's Continue: Another announcer, Search engine, AI, Social media, Other as pills. Another announcer moves on in one tap; the others open a line to type which one, with Continue. Not now keeps the pick. Screen 1's Not now and booth partners skip it. Goes to Home until screen 3 exists. Migration 0042 adds the columns |
| Onboarding exit and Phase 3, upload engine | In review (PR "Onboarding exit and upload engine", Dec 1). The end of onboarding slides left and fades. `POST /api/uploads/read` reads up to 10 files (PDF, JPG, PNG, WebP, HEIC, .xlsx, CSV, .txt) plus pasted text in memory with Claude Sonnet 5.5 through OpenRouter and returns rosters, stats, schedules and problems. Server side only; no upload screen yet. Migration 0043 adds the `upload` spend route (Jed's YES, Dec 1; the deploy runs it) |
| Phase 3, onboarding screen 3 | In review (PR "Onboarding screen 3"): `/welcome/roster`, after screen 2: "Upload Your First Roster to Get Started" and the drop box. A dropped roster is read by the upload engine, the team is made (asking only for the name, mascot or sport the file doesn't give), and the first board shows as player tiles with "Looks right?": Yes to Home, Something's off to Teams. Not now skips it. Migration 0044 adds `users.first_roster_at` (Jed's YES, Dec 1; the deploy runs it). Also: the design system's Waiting pieces (a calm, delayed loading animation) on every slow action |
| Phase 3, Teams tab | In review (PR "Teams tab"): `/teams` lists the account's teams, one row each with a thin line between: name and mascot (sport and season under it), Roster, Stats and Schedule as Yes/No with the orange warning on anything more than 8 days old, games called, last updated, and Delete with an 8-second undo line. Every column sorts (last updated first); a search line sits above. The name turns the team's color on hover. A row opens `/teams/[id]` (a placeholder). Before there's a team, screen 3's drop box makes one. The upload engine now splits "Los Angeles Rams" into place and mascot and returns the team's color. Migration 0045 dates each part (Jed's YES, Dec 1; the deploy runs it) |
| Phase 3, team page | In review (PR "Team page"): `/teams/[id]` with no sub-header, the team's name and year large, one upload row (any file; a roster on a team with players asks New roster or Add to this roster), and the player grid, one thin line per player: #, name and position, pronunciation ("Add pronunciation" in one tap), year, ht/wt, stats, storylines, delete. A click edits a cell; undo and redo above it; Add player under it; shared numbers and what an upload found as quiet notes above. Also: the header no longer follows the page down. No migration |
| Phase 4, Create Game | In review (PR "Create Game"): `/games/new` with Home and Away search lines (your teams as you type, the other line's sport first, a warning for a different sport, "Upload a new team" last, which opens Teams' drop box and comes back with the new team), the stadium button for a neutral site (lines become Team 1 and Team 2), then Schedule game (date and Start time lines in your time zone; Games shows "Scheduled for …" briefly) and Start game (a placeholder). Mic check stays hidden until its screen exists. Under them, "Same or similar names": shared or sound-alike last names, better stats first, with a pick of who opens. Teams gains a Create team button. Migration 0046 (Jed's YES, Dec 2; the deploy runs it) |
| Phase 4, Games tab | In review (PR "Games tab"): `/games` with a large Create game button, one search line, Scheduled (soonest first: date over start time, "Away at Home" or "vs." at a neutral site, Partner Y/N, a reminder email switch, Delete, and Mic check, Test board, Invite and Start game under the teams; a passed game is dimmed) above Completed (newest first, with the final score). Every column sorts; Delete has the 8-second undo. A scheduled row opens Create Game as "Change game". Mic check, Test board and Invite are placeholder pages. Migration 0047 (Jed's YES, Dec 2; the deploy runs it) |
| Phase 4, Home | In review (PR "Home"): `/home` with the next three scheduled games (date over time, the four buttons, View all games), a welcome line that changes each visit, Create a team / Create a game / View games, the first-game checklist until a game is called (only real actions tick; unticked items are links), and "Your activity": games created, games called, tiles shown and teams created as small running-total lines with 1w to All (1m default), or one friendly line before there's anything. Migration 0048 (Jed's YES, Dec 2; the deploy runs it) |
| Phase 4, profile window | In review (PR "Profile window"): the profile button opens a centered window with the sections on the left: Profile (name, email, sports, role; each change saves itself), Analytics (Home's charts, larger), Personalization (Light or Night booth, which changes the whole app at once, is saved on the account and has no light flash; "Upload your own board" coming soon), Notifications (reminder and recap emails; nothing sends until phase 6) and Subscription ("Free while we launch."). Sign out and Close at the bottom left. Games greys its reminder switches when the account's are off. Migration 0049 (Jed's YES, Dec 2; the deploy runs it) |
| Phase 5, practice data | In review (PR "Practice data"): two made-up basketball teams, the Ashford Glen Falcons and the Kettle Creek Comets, in `lib/practice/basketball.json`. Each has 14 players with positions, grades, ht/wt, pronunciations, facts, four games of season stats (numbers and stat lines) and a 22-game schedule. They include hard names, two Carters, and a 0 and a 00. `npm run db:seed-practice -- --email <you>` loads them and their Dec 11 game into an account. `docs/practice-script.md` is a 3-minute call of that game (tip-off, then the last two minutes), and `e2e/fixtures/basketball-call.wav` is the Mac voice reading it, for the fake-mic test once the live board exists. Jed's answers (Dec 2): new teams; used by the seed, the landing demo (data only for now) and a testrun2 demo account (after his YES); no onboarding practice step. No migration |
| Contrast and spacing fixes | In review (PR "Contrast and spacing fixes"): Jed (Dec 3) asked for no dark text on a dark background and less empty space; an audit of every screen found both, and he said go ahead. The Games "+ Create game" button had dark text on azure: the class merger took the text sizes (`text-lead` and the rest) for colors and dropped its white, now fixed for every component. Passed games show in slate instead of fading to 55% (which fell under 4.5:1), and say "Passed" under the time (Jed, Dec 3: slate alone was too close to the upcoming games). Spacing: 64px between sections (was 112), 40px between groups (was 56), 40px at the bottom of each page, and placeholder screens start at 40px like the rest. No migration |
| Phase 5, practice data | Merged (bwscampus/spotter#90, Dec 3); seeded on testrun2 for Jed's account (his YES, Dec 3): two made-up basketball teams, the Ashford Glen Falcons and the Kettle Creek Comets, in `lib/practice/basketball.json`. Each has 14 players with positions, grades, ht/wt, pronunciations, facts, four games of season stats (numbers and stat lines) and a 22-game schedule. They include hard names, two Carters, and a 0 and a 00. `npm run db:seed-practice -- --email <you>` loads them and their Dec 11 game into an account. `docs/practice-script.md` is a 3-minute call of that game (tip-off, then the last two minutes), and `e2e/fixtures/basketball-call.wav` is the Mac voice reading it, for the fake-mic test once the live board exists. Jed's answers (Dec 2): new teams; used by the seed, the landing demo (data only for now) and a testrun2 demo account (after his YES); no onboarding practice step. No migration |
| Phase 5, board layout mockups | Jed (Dec 3): users pick any of the three, or upload their own later (answer 18). In review (PR "Board layout mockups", branch `feat/board-mockups`). Three live-board layouts with the practice teams at `/dev/styleguide/live-board?layout=a\|b\|c&state=rest\|open`: A, a box board after his college and pro boards (an open box spans the team and the rest close up); B, a card grid after his football photo (an open card takes two columns and three rows, the rest drop their stat line); C, number rows after his basketball prep board (an open player fills a fixed space at the top of the team, nothing moves). All share the top bar, the left column of storylines and schedules, and the transcript bar. No animation, glass or blur; nothing scrolls or overlaps at 1280x800 or 1440x900; all text 18px or more and 4.5:1. Screenshots in `docs/screens/live-board/`. Nothing real is built |
| Phase 5, live screen | In review (PR "Live screen"): Start game makes the game live (a scheduled one before its day opens its test board, Dec 6; at first its mic check) and opens `/games/[id]/live`, with no header: the top bar (Turn on mic, the sound level, "Not listening", the matchup, Full screen, "…" with Audio, Refresh info and the board for this game, End game), the left column with each team's coach, storylines and schedule (only what exists), the board in team colors, and the transcript bar. Every tile opens on a click or tap, one per team, Esc closes the newest; nothing animates. The first game of a sport asks which board (basketball and football three each; volleyball, baseball and ice hockey one; no default); later games open with the last one used. The screen stays awake. End game asks once, then the post-game placeholder, and the game moves to Completed. Until then Games lists it under "Live now" with Resume. The team page edits the coach and storylines, which uploads also pick up. Migration 0050, applied on testrun2 with Jed's YES (Dec 3), ahead of this PR's merge: it only adds columns, so the current testrun2 code is unaffected |
| Phase 5, voice | In review (PR "Voice"): Turn on mic streams to Deepgram and the matcher in the browser, and a name said opens that player's tile in place, with nothing on the path awaiting, fetching or storing (`test/cardPathIsolation.test.ts`). Up to three open on the whole board, a fourth closing the one named longest ago; the newest has the accent outline; an open player said again changes nothing. Namesakes both open until there's a pick (Create Game, or two × on the same tile); scoring words put scoring stats first; Esc or X closes the newest (2 and 3 the others) and tells the matcher it was wrong. The light says Listening; after 75 quiet seconds the transcript bar says "Not hearing anything" until words come back. Mockups of all nine boards with three open in `docs/screens/live-voice/`. Jed's three practice calls play through the fake mic in `e2e/voice.spec.ts`. No migration |
| Landing page | In review (PR "Landing page"): `/` is Jed's landing demo (Dec 3) built from our design system: the press box intro (one pull back from the window, the headset sliding in, the view changing sport every 2.8 s), the words on a frosted panel ("Say the name. See the stats."), See a demo and Sign in / Create an account (on a phone, Send to my laptop and Copy link), the demo spot, the privacy line, Paper vs StatCast, How it works, Upload your own template with the paper collage, Never butcher a name, Storylines and the closing call. Every board on it, the hero laptop included, is the real live board (box board) with the practice teams, a different name "heard" every few seconds and its tile opening. Everything holds still in a hidden tab, offscreen, or with reduced motion. Our bottom bar replaces the demo's footer. Screenshots in `docs/screens/landing/`. No migration |
| Phase 5, storylines | In review (PR "Storylines"): storylines worked out in code from the two teams' uploads, with no AI writing and no web: team leaders (one per player, up to three a team), milestones within reach (career totals only), player season highs (game-by-game lines), win or loss streaks of 3 or more, team form, team season highs, earlier meetings and shared opponents, and the uploaded team storylines split at a natural break with the file's words. Each has a headline of 8 words or fewer, a support line, who it's about and its upload ("From Comets stats, uploaded Dec 4"). Create Game has a Storylines section under "Same or similar names" (pin, hide, edit, add your own, move up and down; 5 of 8 pinned by default), saved with Schedule game or Start game. The live screen's left column shows each team's pinned headlines in large type between the coach and the schedule, and an open tile lights its player's storylines, bringing one that didn't fit into the last slot. The upload reader now keeps career totals and game-by-game lines. Start game from Create Game now keeps the "Same or similar names" pick. Screenshots in `docs/screens/storylines/`. Migration 0051 (Jed's YES, Dec 5; the deploy runs it) |
| Item 1, Post-Game Screen | Merged ([bwscampus/spotter#97](https://github.com/bwscampus/spotter/pull/97), branch `feat/post-game`, Dec 5; Jed OK'd the mockup the same day): End game now sends the laptop's counts, and `/games/[id]/recap` shows "Game over", the date, tiles shown, the final score (typed under each team in the order they're named, optional, saves itself), Names said most (top 5, both teams), and Missed or unsure (top 5, then Show all) with Fix pronunciation: one tap on "Teach it as …" when this laptop knows what the mic heard, and a line to type how you say it. One big "Set up your next game", then Print board and Invite a partner for next game (both "Coming soon." pages). A completed game's row in Games opens its recap, and the score shows there away first. A game from before this says "No recap was saved for this game."; a team's next upload drops its names from old recaps. The mockup stays at `/dev/styleguide/recap`; screenshots in `docs/screens/post-game/`. Migration 0052 (Jed's YES for testrun2 on Dec 5; the deploy runs it when the PR merges) |
| Item 2, game-day emails | Merged ([bwscampus/spotter#98](https://github.com/bwscampus/spotter/pull/98), branch `feat/game-emails`, Dec 6; Jed OK'd the plan and the mockup the same day). Checked on testrun2 after the deploy: 0053 applied, and the `game-emails` service's run at 06:43 UTC got 200. Through Resend from `EMAIL_FROM`, with Reply-To from `EMAIL_REPLY_TO` when set: the day before at 9 AM in the game's time zone, about 90 minutes before the day's first game, and the recap at 8 AM the next morning, for scheduled games, one email per day however many games; between seasons, one tip a month at most (six, in order) and a "season starts in two weeks" email, held until `MAILING_ADDRESS` is set. Each has one-click "Turn off …" (`/unsubscribe`, and mail apps' own Unsubscribe button). Profile, Notifications has a third switch, "Tips and season news". Railway's `game-emails` cron service runs the job every 10 minutes on testrun2 (`POST /api/cron/emails`, `CRON_SECRET`). Every email is drawn at `/dev/styleguide/emails`; screenshots in `docs/screens/game-emails/`. Migration 0053 (`users.tips_emails`, `called_games.scheduled_at`, `email_sends`): Jed's YES for testrun2 on Dec 6 (environment testrun2, database `7695089524351545403`, newest migration there `0052_game_recap.sql`); the deploy ran it. testrun2's Resend key is refused (401) until Jed replaces it, so no email arrives there before then |
| Mic check removed | Merged ([bwscampus/spotter#99](https://github.com/bwscampus/spotter/pull/99), branch `feat/no-mic-check`, Dec 6; Jed: "Can we just get rid of that? Completely? You can update the spec"). No Mic check button on Games or Home, no "Do a mic check" step, no `/games/[id]/mic-check` page. Start game before a game's day opens its test board. Safari on a laptop is let in like Chrome: no extra line on Sign-In, and `users.mic_check_required` is no longer set (the column stays until a week after launch). The 90-minute email says "When you get to the press box, open StatCast on your laptop and turn on your mic." with "Open your board" (the test board), and tip 2 is "Tip: try your board before the game". Also two email answers: the 90-minute email goes only before the day's first game and is skipped that day when that game was scheduled inside 90 minutes; a game started on the spot gets the recap. The spec is updated; the screen before the mic prompt and the blocked-mic help moved to its Live Screen section (Jed, Dec 6). No migration |
| Item 3, booth-partner invite | Merged ([bwscampus/spotter#100](https://github.com/bwscampus/spotter/pull/100), branch `feat/partner-invite`, Dec 6; Jed OK'd the plan and the mockup the same day: "Looks good, build it"). `/games/[id]/invite`: the game's one link (Copy link, or Email it after seeing the exact email; the address is used once and never kept), who joined with Remove, and Make a new link; up to 2 partners until the game ends. `/join/<token>`: who invited you to which game, the usual sign-in beside it, a name-only Welcome for a new account, then Join the game. The partner's own board at `/games/booth/[id]/live` (their board choice, their mic, Leave game); a name either mic opens, or a tap, opens on every board in the booth, with "Opened by Sam" on the other boards; closes stay on each board. The bottom bar's line: "Sam Ortiz joined: both mics on" / "… left". The host's End game (or Delete) shows partners the square pop-up with Continue and Close; Remove shows "removed you" with Close only. The partner keeps a completed row in Games, "As booth partner", with no recap, and gets the 90-minute email if they joined 90 minutes or more before. The recap's "Invite a partner for next game" goes to the next scheduled game's Invite, else Create Game. Migration 0054 (testrun2 waits for Jed's YES) |
| Item 4, Print | Merged ([bwscampus/spotter#101](https://github.com/bwscampus/spotter/pull/101), branch `feat/print`, Dec 6; Jed OK'd the plan, the classic mockup and the My board mockup the same day: "Looks good, build it"). `/games/[id]/print`, from Print on a scheduled game in Games and from the post-game page's Print board: What to print is My board (the board the announcer picked for the sport, printed as it looks before the game, one sheet for basketball and one per possession for football; shown only once they've picked one), Classic board (team colors; each player's number, name, position, year and height, season stats and pinned storylines; 11x17 both teams side by side, 8.5x11 one team per page; football split into offense and defense) or Partner sheet (one 8.5x11 page, both rosters and the pinned storylines). Paper is 11 x 17 or 8.5 x 11, and Print opens the browser's print window, where only the pages print. Every page ends "Made with StatCast · thestatcast.com". An uploaded board of their own (row 18, a later phase) will print through My board. Mockups at `/dev/styleguide/print`; screenshots and PDFs in `docs/screens/print/`. No migration |
| Items 5 to 9, launch-ready | In review (PR "Launch-ready", branch `feat/launch-ready`, Dec 6). Jed: "Make all product decisions on your own (only this once, an exception)", so every product call is listed below as "Claude's call, Dec 6 (Jed delegated)", for him to overturn. **5, analytics:** the spec's 26 events, recorded on production and testrun2 only, into our own `app_events` (no Plausible): the four public-site events with no account and a per-tab id, the rest from the server where the action happens, tiles counted once at End game; `/admin` for an account with `is_admin` (anyone else: not found) with the north star, the funnel, today's spend, the one-tap answers and the accounts; the two one-tap questions. **6, pages:** Privacy, Terms, Contact (sends to `EMAIL_REPLY_TO`, stores nothing, 5 an hour) and About; Profile, Account with Delete my account. **7, plans:** `users.plan`, `game_passes`, `free_forever`, `stripe_customer_id`, changed only by the database owner; the first 12 to finish sign-up on production are free forever; `canStart` runs at Start game with `CHARGING = false`; Subscription says free forever for them; Pro and free-forever can leave the print footer off. **8, audit:** `docs/LAUNCH_CHECKLIST.md`; server errors logged as one line with Railway's request id; `SENTRY_DSN` gone. **9, launch prep:** `.railway/railway.ts` names every variable and the `game-emails` cron; DEV_NOTES, Launch day. Migration 0055 (merging is Jed's YES for testrun2, Dec 6 plan) |
| The rest of the build | Jed's ten items (Dec 5), in order, each its own branch and PR, stopping for his merge: 1 Post-Game Screen, 2 game-day emails, 3 booth-partner invite, 4 print, 5 analytics and `/admin`, 6 Privacy/Terms/Contact/About and Delete my account, 7 payment groundwork, 8 full audit (`docs/LAUNCH_CHECKLIST.md`), 9 launch prep, 10 production database wipe |

A new session should read this file first, then `docs/SPEC.md`, `docs/DESIGN_HANDOFF.md` and the design files.

## What the clean slate is

- **`/`** was a placeholder page (now the landing page). **`/api/health`** is Railway's health check, and it pings the database. **`/api/deepgram/token`** and **`/api/deepgram/check-keyterms`** are the engine's server half.
- **Next.js 16.4.6 with its new-app defaults** (`create-next-app@16.4.6`): Cache Components, partial prefetching, and Tailwind 4 through Turbopack. So `/api/health` calls `connection()` instead of `export const dynamic`, which Cache Components doesn't allow.
- **shadcn/ui 4.23** (`npx shadcn init -d`): style `base-nova` on Base UI, neutral colours, and `components/ui/button.tsx` as the first component. Its `cn` helper is the `cn` package, which shadcn publishes itself.
- **Scripts:** `dev`, `build`, `start` (migrate, then `next start`, which is what Railway runs), `check` (`next typegen`, `tsc`, `eslint`), `test`, `test:db`, `test:e2e`, `db:migrate`, `format`.
- **Railway's `testrun2` settings, read Dec 1:** Railpack; build `npm run build`; start `npm run start`; health check `/api/health` with 120 s; 0.5 vCPU and 500 MB; deploys `testrun2` after CI passes. Nothing about them changed.
- **CI:** the browser test job runs on every push now, because its smoke tests need no Deepgram key, and a failure fails the run. Before, it was optional and needed the key.
- **Kept besides the keep list**, because the repo or the deploy needs them: `.github/` (CI, Dependabot), `.githooks/` and `scripts/check-staged-paths.mjs` (they refuse the live-stats test set), `.railway/railway.ts`, `instrumentation.ts` with the startup config check (`lib/server/startup.ts`, `config.ts`), `lib/securityHeaders.ts`, `AGENTS.md`, `LICENSE.md`, `README.md`, `THIRD_PARTY_NOTICES.md`, `test/testSetNotTracked.test.ts`.
- **Rewritten, not dropped: the cleanup timer** (`lib/server/housekeeping.ts`, started from `instrumentation.ts`). It deletes shared game logs and crash reports past their keep dates, drafts never started, and old wrong-password counts, and ends stale booth games. The privacy policy promises the shared-log deletion, so it can't wait for the rebuild. It now calls the database's own functions instead of the old repos.
- **Removed besides phases 1 to 7b:** `proxy.ts` (it sent visitors to a sign-in page that no longer exists), the PostCSS config, `docs/legacy/`, `docs/screens/`, and the other docs not on the keep list.

## The keep list (approved by Jed, Dec 1)

Jed decided on Dec 1 to rebuild from scratch on `testrun2`. **Everything on testrun2 is replaced, phases 1 to 7b included, except the keep list below.** The clean-slate PR deleted the rest. The old side branches are still there until Jed says to delete them.

What was found: the engine (16 files in `lib/matching/`, `lib/deepgram/`, `lib/audio/` and `public/pcm-capture-worklet.js`) is byte-for-byte identical on `main`, `v1` and `testrun2`, and matches `test/fixtures/g1-v3.sha256` on all three. The older side branches hold an older `numbers.ts`, without the hockey and soccer vetoes. testrun2 has the best-tested copy: 17 engine test files, 513 tests, all passing on Dec 1.

**Keep:**

- **The engine, unchanged:** the 16 files, `test/fixtures/g1-v3.sha256` and `test/g1Ported.test.ts`.
- **The engine's helpers outside those folders:** `lib/rosters/buildWatchlist.ts`, `spokenForms.ts`, `suffix.ts`, `jerseyForms.ts`, `similarJerseys.ts`, `types.ts`; `lib/watchlist.ts`; `lib/cards/cardFace.ts` and `lines.ts`; `lib/messages.ts`; `lib/brand.ts`. The compile also needed `lib/game/teamCues.ts` (for `test/jerseyMatching.test.ts`).
- **The token routes:** `app/api/deepgram/token/route.ts` and `app/api/deepgram/check-keyterms/route.ts`, and what they need to compile: the server half of sign-in and the spend ledger (`lib/server/auth.ts`, `session.ts`, `sessionCookie.ts`, `db.ts`, `request.ts`, `usage.ts`; `lib/auth/approval.ts`; `lib/usage/body.ts`, `limits.ts`; `lib/cards/statKeys.ts`).
- **The engine's tests:** `jerseyMatching`, `numbers`, `crossRosterLookAlikes`, `heardAs`, `sportsCalls`, `spotFixes`, `stars`, `suffixes`, `scoringCue`, `deepgramConfig`, `deepgramStream`, `silentWav`, `pcmWorklet`, `micSource`, `isolation`, `cardPathIsolation`, and `e2e/fixtures/`. Nine of them went through removed code, so they're parked in `test/parked/` (not run) until they're rewritten against the new build (`test/parked/README.md`).
- **The guard rails:** `.claude/hooks/protect-ported.mjs`, `.claude/settings.json`, the `reviewer` agent (replaced Dec 1 by `spec-reviewer`) and the `new-migration` skill.
- **The database:** `db/migrations/` and `scripts/migrate.mjs`, all of them, untouched.
- **The docs:** `docs/SPEC.md`, `docs/DESIGN_HANDOFF.md`, `design/canvas/project/`, `docs/SECURITY-GAPS.md`, `docs/LEGACY_NOTES.md`.

**Drop:**

- Phases 1 to 7b: the `sb-` design system, the live board (`components/board/`), the website, sign-in, setup, Home, Teams, upload, `lib/practice/` and `lib/demo/`.
- The uncommitted phase 8 `lib/storylines/`. It isn't in git; it's in a local stash on Jed's Mac (`git stash list`: "lib/storylines: phase 8 storylines, dropped from the keep list Dec 1").
- The side branches `v6-push2-b`, `v6-push2-c`, `main-live-stats-option` and `next-security-upgrade`, once Jed says delete.

**Still holds for the new build:** the live path never waits, fetches or stores, so the new board's box-opening code needs the same rule, and `cardPathIsolation` is rewritten to point at it. `CLAUDE.md` describes the old phase plan and needs rewriting with the new one.

## Still open (ask Jed; don't decide)

### Where the new spec (Dec 1) disagreed, and how it's settled

Jed, Dec 1: **"Listen to spec always."** The spec wins over CLAUDE.md's product choices, the kept code and the designs. Each disagreement is settled that way:

- **Sign-in:** Google or an emailed sign-in link, with no passwords. The old build's password code, lockout and reset links aren't carried into the new build. The migrations that hold them stay, as every migration does. How long a sign-in link lasts is still open.
- **The designs:** the spec wins on looks too, with liquid glass, clean animations and as few boxes as possible. The Scorebook files in `design/canvas/project/` and `docs/DESIGN_HANDOFF.md` apply only where the spec is silent.
- **Dark mode:** none, per the spec: no white-on-black, and a dimmer, warmer "Night booth" tone instead. The palette image's "Charcoal: Dark mode" swatch isn't used.
- **Safari:** ~~Safari users can sign up, but must pass the mic check.~~ Superseded Dec 6: Safari is let in as it is. Firefox and other browsers see "Use Chrome or Edge" before sign-up.
- **The live board:** a replica of the paper boards, with storylines and schedule on the left, team colours, bigger names and numbers, smaller stats, no animation, and tiles that never overlap.
- **Event names:** the spec's list. Adding them is a new migration when analytics is built, and `app_events_name_check` goes back `NOT VALID`.
- **CLAUDE.md's "SPEC section 12" (branches) and "section 13" (no live stats from the voice):** the spec says nothing on either, so CLAUDE.md's rules stand.

### Still open in the spec itself

- **The spec's own open decisions:**
  - a practice step before the first upload
  - Pro's price and game count
  - whether "Upload your own template" is free
  - the video and social links ("will input soon")
- **From the contrast and spacing audit (Dec 3):**
  - Disabled blue buttons (Continue on Welcome before a name is typed) are white at half strength on azure, about 1.6:1. Accessibility rules allow faint disabled buttons. Keep them, or make a disabled button a quiet outline?
  - The short sign-in style forms (sign-in, Use Chrome, reset, verify) sit centred in the window, which leaves most of those screens empty. Keep them centred, or move them near the top?

These were open before the clean slate and are still decisions, whatever the new build looks like.

- **Safari.** Not tested: nothing in this session can drive Safari, and the browser tests run Chromium only. So Safari and Firefox are still sent to `/use-chrome` for the live board (the mic check is gone, Dec 6), and that page carries a `[PLACEHOLDER: TESTING]` line. Someone has to call a practice game in Safari by hand before the block comes off.
- **Board text size.** The board draws at 18px (the handoff's number). The calibration default Jed chose (378px for 10 cm, read from 3 ft) works out to about 23px. Which one a new account starts at is settled in phase 10 with the calibration page.
- ~~**The old sound check saved "heard as" spellings** for names the mic got wrong. The new three-name mic check doesn't. Phase 8 (which replaces the old sound check page) needs Jed's answer: keep that, or drop it.~~ Moot: the mic check was removed (Dec 6).
- **A guest in a booth has no "Leave booth" button** on the new board, and partner alerts say "A booth partner" because the booth doesn't carry names. Both come with the booth screens in phase 8.
- **Founder facts on the website.** The home page shows `[PLACEHOLDER]` for the founder's name, his note, and how long his board took per game. Jed has to write or confirm them.
- **What the shared game log keeps.** The handoff's copy says "player names replaced by numbers". The code (`lib/log/scrub.ts`) keeps last names, because a missed name can't be found without them, and replaces first names and school names with tags. The privacy policy says what the code does. The Recap and Settings copy (phases 9 and 10) need Jed's choice: change the words, or change what the log keeps.
- **Contact details.** The designs show `hello@` and `privacy@` at a placeholder domain. The pages use the one address the code already has (`CONTACT_EMAIL` in `lib/ui/site.ts`) for both. The reply time on Contact stays `[PLACEHOLDER: response time]`.
- **"Coming soon" sports.** The design's home page lists soccer, softball, lacrosse and water polo as coming soon. The spec says those are hidden and offers nothing about when, so the sentence is left out.
- **Email on `testrun2` doesn't send (found Dec 1).** Railway's logs show Resend refusing both emails it was asked to send (`send_failed 401`, Nov 19 and Dec 1): the `RESEND_API_KEY` in testrun2's variables is wrong or revoked. Jed makes a new key at resend.com and pastes it into Railway himself (spotter project, testrun2, spotter service, Variables), checks `EMAIL_FROM` and `APP_URL` there, and deploys.
- ~~**Google sign-in on `testrun2` (found Dec 1).** The button draws, but Google refuses the sign-in before anything reaches our server: its own request comes back 403 on `https://spotter-testrun2.up.railway.app` and not on `thestatcast.com`, with the same client ID on both. That is what Google does when a web address is not on the client's list. **Jed's to do:** in Google Cloud Console, APIs & Services, Credentials, open the OAuth client and add `https://spotter-testrun2.up.railway.app` under "Authorized JavaScript origins". No code change. If sign-in then says "not available right now", the `testrun2` environment is missing `GOOGLE_CLIENT_ID` (the server's copy of the same ID).~~ Superseded by the sign-in PR (Dec 1): Google is a redirect, and there is no password sign-up.
- ~~**"You already have an account" on sign-up (W-SignUp-Exists) is not built**, on purpose. Saying it would let anyone type an address and learn whether it has an account, which the security standard forbids (AUTH-7) and today's sign-up is written to prevent. Instead everyone goes to "Check your email", and an address that already has an account gets an email saying so. Jed can overrule this; it is a real trade between friendliness and privacy.~~ Superseded by the sign-in PR (Dec 1): Google is a redirect, and there is no password sign-up.
- ~~**Sign-up still gives a careful observer a way to tell a new address from one that has an account**, as it did before this rebuild: a new address is signed in at once (a cookie is set) and its email takes a moment to send; an existing one gets neither. It is limited to five tries an hour per network and recorded as a Low gap (`docs/SECURITY-GAPS.md`, AUTH-7). Closing it fully means a new account is not signed in until it opens its confirmation link, which changes today's "look around while you wait". Jed to decide.~~ Superseded by the sign-in PR (Dec 1): Google is a redirect, and there is no password sign-up.
- ~~**Google's button is Google's own**, not the design's drawing of one: Google draws it in its own frame and doesn't allow another look. It is 40px tall, the tallest Google offers, so it is the one control under 44px.~~ Superseded by the sign-in PR (Dec 1): Google is a redirect, and there is no password sign-up.
- ~~**A wrong address at sign-up can't be fixed by the person**: the account already exists under the typo. "Check your email" says to write to us. Changing an account's email is not in any design.~~ Superseded by the sign-in PR (Dec 1): Google is a redirect, and there is no password sign-up.
- **Commitment** is a roster field in the spec and appears in no design.
- **The new build's plan.** Phases, order and scope. Nothing gets built until Jed approves one.
- ~~**The profile button, dropdown or window (found Dec 1).** The spec's Home header says "drop-down account menu"; its "Top-Right Corner Profile" section says "No longer a dropdown" and describes a centred pop-up window. The later section is the one to build.~~ Built Dec 2 as the window (PR "Profile window").
- **Before the sign-in PR merges (Dec 1), Jed's steps:**
  - In Railway (spotter, testrun2, spotter service, Variables): `BETTER_AUTH_SECRET` (from the clipboard), and check that `GOOGLE_CLIENT_SECRET` is there, `EMAIL_FROM` reads `StatCast <team@updates.thestatcast.com>` and `APP_URL` reads `https://test.thestatcast.com` (Better Auth accepts sign-ins only from that address).
  - In Google Cloud Console: add the redirect addresses `http://localhost:3000/api/auth/callback/google` and `https://test.thestatcast.com/api/auth/callback/google` (testrun2's address is test.thestatcast.com, Jed, Dec 1).
  - ~~Say YES to migration 0039 running on testrun2's database~~ **YES, Dec 1**, after Claude showed environment `testrun2`, database id `7695089524351545403`, newest migration 0038 and 0 accounts. The deploy runs it by itself.
- ~~Say YES to migration 0041 running on testrun2~~ **YES, Dec 2**, after Claude showed environment `testrun2`, database id `7695089524351545403`, newest migration 0040 and 1 account (not yet onboarded, so it meets Welcome on its next laptop visit). 0041 changes no rows. The deploy runs it
- ~~Say YES to migration 0042 running on testrun2~~ **YES, Dec 2**, after Claude showed environment `testrun2`, database id `7695089524351545403`, newest migration 0040 (0041 waited on a re-run of the CI that a flaky test failed after #80 merged) and 1 account, not past screen 1, so 0042's fill-in touches no row. The deploy runs it
- ~~Say YES to migration 0049 running on testrun2~~ **YES, Dec 2**, after Claude showed environment `testrun2`, database id `7695089524351545403`, newest migration 0048 and 1 account. 0049 adds three columns with defaults (Light, both email switches on) and changes nothing else. The deploy after the profile window's PR merges runs it
- ~~Say YES to migration 0048 running on testrun2~~ **YES, Dec 2**, after Claude showed environment `testrun2`, database id `7695089524351545403`, newest migration 0047, 1 account and 0 games, so 0048's fill-in of `created_at` touches no row. The deploy after PR #88 merges runs it
- ~~Say YES to migration 0047 running on testrun2~~ **YES, Dec 2**, after Claude showed environment `testrun2`, database id `7695089524351545403`, newest migration 0046, 1 account and 0 games. 0047 only adds columns and changes no rows. The deploy after PR #87 merges runs it
- ~~Say YES to migration 0046 running on testrun2~~ **YES, Dec 2**, after Claude showed environment `testrun2`, database id `7695089524351545403`, newest migration 0045, 1 account and 0 games. 0046 only adds columns and changes no rows. The deploy after PR #86 merges runs it
- **Jed's laptop has no `DATABASE_URL` in `.env.local` (found Dec 1).** The dev server can't reach the local database, so sign-in can't be tried on localhost until the line `DATABASE_URL=postgresql://postgres:postgres@localhost:55434/postgres` is added. Claude can't read the file to check.
- **The bottom bar's name goes to Home (Dec 1).** Once sign-in exists, a signed-out visitor on Privacy who clicks it meets the sign-in gate. Revisit with sign-in.

## Jed's answers to the open questions

| # | Question | Answer |
|---|---|---|
| 1 | Legal facts | Providers from the code; the rest `[PLACEHOLDER]` |
| 2 | Age policy | 13 and up |
| 3 | Lockout | 5 wrong tries, 15 minutes; reset links 30 minutes; passwords 10+ |
| 4 | "About 15 minutes" | Sentence removed |
| 5 | Phone demo | No preference; laptop-width board with sideways scroll |
| 6 | Phones, signed in | View only |
| 7 | Hockey | H1 number lookup; volleyball and baseball use it too |
| 8 | Team = one school, one sport | Yes |
| 9 | Upload limits | 20 MB, 10 files |
| 10 | Save with unchecked flags | Yes |
| 11 | Storylines on board | Up to 8 pinned; 8-word headlines |
| 12 | Booth partners | Max 2, own accounts, ~~codes end with the game, no O or I, 6 characters~~ Superseded Dec 6: one link per game, no code; it works until the host ends the game |
| 13 | Start before game day | ~~Opens the mic check~~ Superseded Dec 6: opens the game's test board |
| 14 | Wrong-fact reports | Email to Jed + admin page; announcer emailed when fixed |
| 15 | Default calibration | 378 px for 10 cm, 3 ft |
| 16 | Basketball home side | **Right** |
| 17 | Final scores | **Asked for on the recap** |
| 18 | Live board layout | The user picks one of three layouts (A box board, B card grid, C number rows: `docs/screens/live-board/`) or uploads their own board (Jed, Dec 3). Uploading your own comes in a later phase; until then Profile's "Upload your own board" says Coming soon. TECH_RULES rule 2 reworded so tiles may move or resize, instantly, never animated (his YES, Dec 3). Superseded later Dec 3: no default ("C should not be a default"); the first game of a sport asks which board, and later games open with the last one used (Phase 5) |
| + | Live screen layouts (Dec 3) | All three basketball layouts, picked per game; football three (unit boxes, formation, number rows), volleyball, baseball and ice hockey one each, all mocked first. The picker shows on the first game of a sport when Start game is pressed, with "Upload your own" coming soon; later games use the last layout used |
| + | Board notes (Dec 3) | A wall in the team color between every unit or group; the named player grows in place; the formation runs bottom to top with the offense at the bottom; football unit boxes may drop long last names to 16px |
| + | Storylines and coach (Dec 3) | From any upload, shown only when they exist, editable on the team page |
| + | Mic on, no voice yet (Dec 3) | The sound level moves; the light says "Not listening" |
| + | Voice: open tiles (Dec 3) | Up to three on the whole board, a fourth closing the oldest; mocked with three open on all nine boards first |
| + | Voice: shared names (Dec 3) | "Always both" when the announcer hasn't picked which one pops up. Every open tile has a small × top right; pressing × twice on the same player when both opened picks that player not to pop up, the same as a pick in Create Game ("the 1 button doesn't work because that deletes both"). Create Game's line now says both open until you pick |
| + | Voice: scoring words (Dec 3) | All sports. Basketball: scores, bucket, layup, dunk, jumper, three, and one, free throw, putback. Football: touchdown, field goal, scores. Volleyball: kill, ace, block. Baseball: home run, homer, RBI, scores. Hockey: goal, scores. The sport's scoring stats move first |
| + | Voice: tests (Dec 3) | Any wrong tile fails. Names caught fails only if it drops more than 3 below the first run's saved count. Kept on Dec 4 after the runs (clean 2 wrong, crowd 6, all names heard in noise): the voice tests stay red until they're gone |
| + | Voice: numbers (Dec 3) | A call by number alone waits for Deepgram's settled words (about a second) before opening; names stay instant |
| + | Voice: game words (Dec 3) | A short list of game words (quarter, half, timeout, foul…) never opens a tile; the matcher itself is unchanged |
| + | Voice: crowd noise (Dec 3) | Names stay instant even though a noisy gym can flash a wrong tile that closes when the words settle |
| + | Voice: the PR (Dec 3) | Goes up after the number and game-word fixes, with the new counts |
| + | Voice: defaults taken (Dec 3, no answer) | Football: a name of a player in the possession not on screen opens nothing. Hockey shows G as goals |
| + | Game status (Dec 3) | Start game makes it live; End game ends it and it moves to Completed |
| + | Full screen (Dec 3) | In the top bar before "…"; leaving it keeps the board working |
| + | Live games on Games (Dec 3) | A "Live now" row above Scheduled lists each live game with a Resume button back to its live screen; it leaves the row when the game is ended |
| + | Migration 0051 on testrun2 (Dec 5) | **YES**. The deploy runs it when PR #96 merges |
| + | Migration 0052 on testrun2 (Dec 5) | **YES**, after seeing environment `testrun2`, database id `7695089524351545403` and newest migration `0051_storylines.sql`. The deploy runs it when PR #97 merges |
| + | Storylines: computed (Dec 4) | Team leaders, win or loss streaks, earlier meetings and shared opponents, team form (last three games against the season average) and team season highs |
| + | Storylines: upload reading (Dec 4) | The reader keeps career totals (for milestones) and game-by-game player lines (for player season highs). Not a player's last three games |
| + | Storylines: left column (Dec 4) | Coach, then storylines in large type, then as much schedule as fits. Headline only |
| + | Storylines: one list (Dec 4) | Uploaded team storylines join the computed ones; player facts stay on the tiles. A long uploaded one is split, keeping the file's words |
| + | Storylines: setup (Dec 4) | A section on Create Game under "Same or similar names", saved with Schedule game or Start game |
| + | Storylines: on air (Dec 4) | Pinned only, up to 8; the top 5 pinned by default. One about both teams shows under each, told from that team's side |
| + | Storylines: highlight (Dec 4) | Lasts while the tile is open; one out of view takes the last visible slot |
| + | Server data | Recap tally yes; sign-up source yes; upload file names no |
| + | Top bar | End game button, plus a Game menu |
| + | Transcript | Thin footer line |
| + | Auto-flip | Three names in a row; the first two pop up top-right |
| + | Mic check | ~~Three names, optional~~ Superseded Dec 6: removed completely |
| + | Storyline size | Never smaller than an open box's pronunciation; "+N more" instead of shrinking |
| + | AI notes import | Kept, as "Add from my notes" in Storylines review |
| + | Scoring and regular lines | Both always shown in an open box |
| + | Live-board keys | X, Tab, and 2 and 3 stay; 1, S and P go |
| + | Product name (Dec 1) | StatCast, in `lib/brand.ts` |
| + | Header rule (Dec 1) | "Unless you are signed out or in a live game, the header is always there." With sign-in (PR "Sign-in"), Privacy, Terms, Contact and About show it only to signed-in visitors |
| + | Create game position (Dec 1) | Beside the profile button at the far right, not right after the tabs as the spec says |
| + | Create game link (Dec 1) | Opens Games until the Create game screen exists. Superseded Dec 2: it opens Create Game |
| + | Profile window (Dec 2) | Profile fields edit in place; Night booth saved on the account (and remembered by the browser, no flash); the account's reminder switch wins over each game's (games' switches grey out with a note); sections on the left like claude.ai's settings, opening on Profile |
| + | Home (Dec 2) | Next 3 upcoming games in compact rows plus View all games; a new welcome line each visit; charts show a running total; unticked checklist items are links |
| + | Games tab (Dec 2) | Mic check a placeholder page; Start game the matchup placeholder; date and start time in one column; "Away at Home" ("vs." neutral); a passed game stays in Scheduled, dimmed; a row click opens Create Game filled in; four frosted pills with Start game blue; Invite a placeholder page |
| + | Create Game (Dec 2) | Away suggests the home team's sport first; typing finds any team, with a warning for another sport. "Upload a new team" goes to Teams and back; Teams gets a Create team button. Neutral site makes the lines Team 1 and Team 2. Schedule opens a date line and a "Start time" line; afterwards Games shows "Scheduled for …" briefly. Mic check hidden until its screen exists. Same/similar names: same or sound-alike last names, better stats first; the announcer picks who opens on the last name alone, the other needs first and last name; both open when both have good stats |
| + | Profile button (Dec 1) | The signed-in person's initials; opens the account window (email and Sign out) |
| + | Onboarding screen 1: Not now (Dec 2) | Skips it for good; whatever was typed or picked is still saved |
| + | Onboarding screen 1: name (Dec 2) | Filled from Google when there is one; email-link sign-ups start empty. Continue needs a name; sports and the announcer row are optional |
| + | Onboarding screen 1: announcer row (Dec 2) | Any number of PA, Play-by-play and Color |
| + | Onboarding screen 1: header (Dec 2) | None, like Sign-In |
| + | Onboarding screen 1: Other (Dec 2) | A plain text line, saved as typed (split at commas) |
| + | Onboarding screen 1: phones (Dec 2) | Seen on the laptop, the first time StatCast opens there; phones keep the continue page |
| + | Onboarding screen 1: button (Dec 2) | "Continue", to Home until screens 2 and 3 exist |
| + | Onboarding screen 2: follow-ups (Dec 2) | Search engine, AI, Social media and Other each open a line to type which one; no choice lists |
| + | Onboarding screen 2: Not now (Dec 2) | Skips it for good, and keeps the pick if one was tapped (with "which" left blank) |
| + | Onboarding screen 2: finishing a typed answer (Dec 2) | A Continue button beside the line, and Enter does the same; every other choice moves on in one tap |
| + | Onboarding screen 2 after screen 1's Not now (Dec 2) | Skipped: Not now on screen 1 skips both |
| + | Public pages' tab (Dec 1) | No tab underlined on Privacy, Terms, Contact and About |
| + | Landing page header (Dec 1) | Never, signed in or not |
| + | Social links (Dec 1) | Their space is kept empty until Jed sends them |
| + | Placeholder pages (Dec 1) | The title and "Coming soon." |
| + | Product name link (Dec 1) | Header and bottom bar both go to Home |
| + | Sign-in email (Dec 1) | From StatCast <team@updates.thestatcast.com>; one button; links last 15 minutes |
| + | Sessions (Dec 1) | 7 days, extended each day it's used |
| + | Sign out (Dec 1) | The profile button opens a small window with the email and Sign out, until the full profile window |
| + | Sign-In screen (Dec 1) | "Welcome to StatCast"; Continue with Google filled, then the email line and "Send me a sign-in link"; "Check your email" with Send it again and Use a different email; less space below "or" |
| + | Browser check (Dec 1) | Comes later, with the mic check |
| + | Old emailed links (Dec 1) | `/auth/verify` and `/reset-password` say passwords are gone, with a Sign in button |
| + | Secrets (Dec 1) | A different BETTER_AUTH_SECRET per environment; Jed pastes testrun2's in Railway |
| + | Bottom bar (Dec 2) | 9/13 of its height: 45px with its border |
| + | Hover (Dec 2) | Every button shows the mouse is on it: frosted ones and the profile button turn a slightly darker gray; Sign out's words and edge turn red with a faint tint |
| + | Laptop browsers (Dec 2) | Chrome, Edge and Chrome-engine browsers (Brave, Arc, Opera, Vivaldi) in; Safari in, with one line on sign-in and a mic check before its first game; Firefox and others see "Use Chrome or Edge" on sign-in and every app page, even when signed in |
| + | Phones and tablets (Dec 2) | Never blocked. Sign-In reads "Send StatCast to your laptop"; after signing in: the laptop email, Copy link, "Remind me tonight at 7", and "Look around on this phone" (view only, two-row header, no Create game) |
| + | Laptop link (Dec 2) | Signs them in on the laptop, once, for 24 hours, and opens where they left off |
| + | Landing page button (Dec 2) | Waits for the landing page |
| + | testrun2's address (Dec 1) | https://test.thestatcast.com |
| + | End of onboarding (Dec 1) | A short slide left and fade, only on clicks that end onboarding |
| + | Upload engine (Dec 1) | One call takes up to 10 files (20 MB each) and pasted text. Types: PDF, JPG, PNG, HEIC, WebP, .xlsx, .csv, .txt (no .xls). Problems: names in stats not on the roster, duplicate numbers, JV vs varsity, a different team, unsure names. Players with no stats aren't a problem. Team name, mascot and year weren't returned at first; since screen 3 (Dec 1) each file returns its team, so the team can be made from the file |
| + | Onboarding exit and upload engine in one PR (Dec 1) | Yes |
| + | Screen 3's first board (Dec 1) | A grid of player tiles (no live board yet) |
| + | Screen 3's "Something's off" (Dec 1) | Opens Teams until the team page is built |
| + | Screen 3's files (Dec 1) | Any files, up to 10, and pasted text |
| + | The team's sport (Dec 1) | From the file; if it doesn't say, asked with sport pills (not screen 1's picks) |
| + | Screen 3's problems (Dec 1) | Quiet notes under the board, players marked on their tiles |
| + | Screen 3 when nothing is read (Dec 1) | Say why, and the drop box comes back |
| + | Who sees screen 3 (Dec 1) | Skipped only by its own Not now (screen 1's Not now doesn't skip it); booth partners and phones never see it |
| + | Practice step before the upload (Dec 1) | Not now |
| + | Migration 0045 on testrun2 (Dec 1) | **YES**. The deploy runs it when PR #84 merges |
| + | Migration 0044 on testrun2 (Dec 1) | **YES**. The deploy runs it when PR #83 merges |
| + | Team page grid (Dec 1) | A Name column with the position beside it; one thin line per player; stats and storylines cut off until clicked |
| + | A roster on a team that has players (Dec 1) | Ask: new roster, or add to this one |
| + | Team page undo (Dec 1) | Edits and deletes, not uploads |
| + | Add player by hand (Dec 1) | Yes, a line under the grid |
| + | The header (Dec 1) | Sits at the top of the page; it doesn't follow you down |
| + | Team color (Dec 1) | From the file, or Claude's knowledge for a well-known college or pro team; none for a high school whose file doesn't show it |
| + | Mascot from knowledge (Dec 1) | Yes for well-known college and pro teams; never for high schools (asked instead). A printed "Los Angeles Rams" is Los Angeles + Rams |
| + | Teams Delete (Dec 1) | No confirm step: the row becomes "… deleted. Undo" for about 8 seconds, then closes |
| + | Teams with no teams (Dec 1) | "No teams yet" and screen 3's drop box; the new team appears in the list |
| + | Teams rows (Dec 1) | A bit thinner than the first mockup, so more show at once |
| + | Loading (Dec 1) | A not-annoying loading animation on anything that takes a while, never on a quick action; while Claude reads: "This may take a few moments." |
| + | Upload size (Dec 1) | At most 90 MB of files in one upload (still 20 MB a file, 10 files) |
| + | Migration 0043 on testrun2 (Dec 1) | **YES**. The deploy runs it when PR #82 merges |
| + | `OPENROUTER_API_KEY` on testrun2 (Dec 1) | Set (Jed). Now in the startup check |
| + | Migration 0040 on testrun2 (Dec 2) | **YES**, after Claude showed environment `testrun2`, database id `7695089524351545403`, newest migration 0039 and 1 account (which gets `mic_check_required = false`). The deploy runs it |
| + | `foundation`'s extra commit | Carried into `testrun2` |
| + | Design files | Committed to `design/canvas/project/` |
| + | Phase 7 | Two PRs: 7a teams list and team page, 7b the upload |
| + | Upload file kinds | Guessed from the name, with a picker to change |
| + | "Add it as Mesa Verde" | Left out for now |
| + | Matcher safety checks on upload | Applied quietly; misread names are a fifth check |
| + | Post-game: what leaves the laptop (Dec 5) | At End game, player ids with counts (most named, missed) and tiles shown. Never the words the mic heard |
| + | Post-game: "missed or unsure" (Dec 5) | All three: close but held back (within about 10% of the score that opens a tile; one such miss lists the player); a voice-opened tile closed within 2 seconds or with the close key; a player tapped open 2 or more times and never opened by voice |
| + | Post-game: Fix pronunciation (Dec 5) | Both ways: one tap on "StatCast heard "…". Teach it as …" when this laptop knows what the mic heard (never a game word or a sound-alike of another player), and a line to type how you say it, always. TECH_RULES gains the exception: a spelling the announcer taps Teach on is saved on that player |
| + | Post-game: names said most (Dec 5) | Top 5, both teams together, with count and team |
| + | Post-game: tiles shown (Dec 5) | One number: every tile opened, by voice or tap. Feeds Home's chart |
| + | Final score order (Dec 5) | The same order as the teams, on the recap and in Games: away first ("Team 1" first at a neutral site) |
| + | Completed games (Dec 5) | The row opens the recap, where the score can be added or changed later. A game from before recaps says "No recap was saved for this game." |
| + | Recaps after a team's next upload (Dec 5) | That team's names drop off its old recaps ("The Comets roster was uploaded again, so its names aren't kept."); score and tiles stay |
| + | Post-game: Set up your next game (Dec 5) | Create Game, empty |
| + | Post-game: Print board and Invite links (Dec 5) | Shown now; both pages are built (items 3 and 4) |
| + | Post-game: empty parts (Dec 5) | A short friendly line ("No missed names.") |
| + | Post-game: missed list (Dec 5) | Top 5, then "Show all N" in place |
| + | Post-game and Storylines (Dec 5) | Wait for #96 before touching the live screen; it merged the same day |
| + | Emails: when (Dec 6) | Day before at 9 AM in the game's time zone; about 90 minutes before the first game of the day ("90 minutes is much better" than 4 hours); the recap at 8 AM the next morning |
| + | Emails: late games (Dec 6) | A game scheduled after its day-before email would have gone gets no day-before email; one scheduled inside 90 minutes gets neither reminder |
| + | Emails: which recaps (Dec 6) | Scheduled games that were called and ended (a scheduled game never started gets none). A game started on the spot gets the recap too (Jed's answer, Dec 6, below) |
| + | Emails: naming the game (Dec 6) | Both schools: "Kettle Creek at Ashford Glen" ("vs." at a neutral site) |
| + | Emails: the recap's contents (Dec 6) | The full recap with players' names (tiles shown, names said most, names missed, Set up your next game); names go through Resend, and the Privacy page must say so |
| + | Emails: the day-before email (Dec 6) | The line and the button only, no "things to check" |
| + | Emails: unsubscribe (Dec 6) | One click turns off that kind of email (reminders, recaps or tips), the same as its switch in Profile, Notifications |
| + | Emails: several games a day (Dec 6) | Combined by day: one day-before and one recap email covering them all, and the 90-minute email only before the first |
| + | Emails: replies (Dec 6) | Reply-To is a separate inbox Jed named (a Railway setting, never in the code). Jed's personal address is never public |
| + | Emails: off-season (Dec 6) | A monthly tip and a season-start email. Off-season means an account that has called a game, with none in the 30 days before or after. Six tips I draft and Jed approves, one a month at most, in order; the season dates are a calendar I draft and Jed approves |
| + | Emails: tips switch (Dec 6) | On by default, with its own switch, "Tips and season news", and a one-click unsubscribe in each |
| + | Emails: mailing address (Dec 6) | Jed gave one for the tips' footer (CAN-SPAM); it's a Railway setting, never in the code |
| + | Emails: the schedule (Dec 6) | A small scheduled Railway service, every 10 minutes, testrun2 first; created only after the plan's OK |
| + | Mic check (Dec 6) | Removed completely ("I can't lie. I don't know how valuable the mic check is. Can we just get rid of that? Completely?"), and the spec updated |
| + | Start game before game day (Dec 6) | Opens that game's test board; on game day it starts the game, as before |
| + | Safari on a laptop (Dec 6) | Let in as it is, with no extra step |
| + | The 90-minute email (Dec 6) | "When you get to the press box, open StatCast on your laptop and turn on your mic." The button is "Open your board", which opens the test board |
| + | Tip 2 (Dec 6) | "Tip: try your board before the game" (Test board) |
| + | A game started on the spot (Dec 6) | Gets the 8 AM recap, in the zone of the account's latest scheduled game (Central if none) |
| + | The 90-minute email when the day's first game was scheduled late (Dec 6) | Skip it that day; it only ever goes before the day's first game |
| + | Season emails for two sports (Dec 6) | One per sport, as built |
| + | The mic check's screen before the mic prompt, and its blocked-mic help (Dec 6) | Moved to Live Screen in the spec: shown the first time Turn on mic is pressed, on the live board and the test board. Built later, with the live board work |
| + | Booth: the partner's mic (Dec 6) | Opens tiles on both boards |
| + | Booth: closing tiles (Dec 6) | Opens are shared; each person closes tiles only on their own board |
| + | Booth: a tile the other laptop opened (Dec 6) | A small, still mark: "Opened by Sam" |
| + | Booth: sending the link (Dec 6) | Copy link, plus Email it: the host types the address, sees the exact email, and StatCast sends it. Never from their contacts |
| + | Booth: seats and end (Dec 6) | Up to 2 partners; the link works until the host ends the game (or the 12-hour stop) |
| + | Booth: TECH_RULES 7 (Dec 6) | A narrow exception: only that game's two teams, pinned storylines and name picks, only while a partner, until the game ends. Read-only |
| + | Booth: the host's recap (Dec 6) | Tiles shown counts every tile the host's board opened, the partner's included. Names said and Missed come only from the host's mic |
| + | Booth: what the partner keeps (Dec 6) | A completed row in their Games, no recap |
| + | Booth: managing it (Dec 6) | The Invite page lists who joined, with Remove and Make a new link |
| + | Booth: the host sees a join (Dec 6) | Games and Home say Partner Y, the Invite page shows the name, and the live board a still line: "Sam Ortiz joined: both mics on" / "… left" (built in the bottom bar, as the mockup showed) |
| + | Booth: before the start (Dec 6) | The partner can open their board any time after joining; it doesn't start the host's game |
| + | Booth: partner emails (Dec 6) | The 90-minute reminder only, if they joined at least 90 minutes before, under their own reminder switch |
| + | Booth: the host ends the game (Dec 6) | The partner sees a square pop-up, "Dana Reyes ended the game.", with Close and Continue (Continue keeps their board, alone) |
| + | Booth: the recap's invite link (Dec 6) | The next scheduled game's Invite page, or Create Game when none is scheduled |
| + | Booth: naming the host (Dec 6) | Their profile name, never their email, or "Your booth partner" |
| + | Print: where (Dec 6) | A Print link on scheduled games in Games; the post-game page's Print board stays |
| + | Print: the look (Dec 6) | A classic spotting board in team colors |
| + | Print: paper (Dec 6) | 11x17 has both teams side by side; 8.5x11 one team per page; football splits offense and defense; the announcer picks the size on the print screen |
| + | Print: the player box (Dec 6) | Number, name, position; year and height; season stats lines; pinned storyline |
| + | Print: the partner sheet (Dec 6) | A choice on the print screen: one 8.5x11 page with both rosters (number, name, position) and the pinned storylines |
| + | Print: the footer (Dec 6) | "Made with StatCast · thestatcast.com" |
| + | Print: a custom board (Dec 6) | "If a user has a custom board design, it should print that design": the board they picked for the sport prints as that board now, and an uploaded board of their own will when that's built. Every tile can't print open on these boards (they hold at most three open), so it prints as it looks before the game |
| + | Print: the classic board (Dec 6) | Still offered, as a choice beside My board and the partner sheet |
| + | Analytics: the public site (Claude's call, Dec 6; Jed delegated) | Our own events table, no Plausible: no cookie, a random id for the tab only, nothing more for Privacy to name |
| + | Analytics: where (Claude's call, Dec 6) | Recorded on production and testrun2 (marked "production" and "preview"); never from a laptop |
| + | Analytics: tiles (Claude's call, Dec 6) | Counted once at End game from the recap's counts (voice, tap, closed within 2 s), so the live board sends nothing |
| + | Analytics: mic_prompt_result (Claude's call, Dec 6) | Read on the recap page after End game from the browser's permission for the site: granted or blocked, per game. A prompt closed without an answer can't be seen, and nothing runs on the live page |
| + | Analytics: reminder opened (Claude's call, Dec 6) | Not tracked: no tracking pixel in our emails |
| + | /admin (Claude's call, Dec 6) | North star (second full game, 20 minutes or more), the funnel over 7 and 30 days, today's spend, the one-tap answers, every account; made an admin only by the database owner |
| + | The one-tap questions (Claude's call, Dec 6) | Both built, each one optional line: under the recap, "What were you trying to do that was hard?" (the spec's "No rating or feedback box" line otherwise stands), and on a failed upload, "What were you trying to upload?" |
| + | Privacy and Terms (Claude's call, Dec 6) | Written from what the code does now; 13 and older, under 18 with a parent's or school's OK; no legal entity or governing law until Jed has one; both say a lawyer hasn't read them (PRIV-1) |
| + | Contact (Claude's call, Dec 6) | Topic, email, message, to `EMAIL_REPLY_TO`; "usually within two days"; nothing stored |
| + | About (Claude's call, Dec 6) | What it is, who it's for, the three steps, the privacy promise; no bio |
| + | Delete my account (Claude's call, Dec 6) | Profile, Account: says what goes, type DELETE, deleted at once, signed out, the browser's StatCast storage cleared, "Your account was deleted." on the home page |
| + | Plans (Claude's call, Dec 6) | Fields and the check built, charging off; the first 12 accounts to finish sign-up on production are free forever; Pro and free-forever can leave the print footer off |
| + | Error tracking (Claude's call, Dec 6) | No Sentry: one log line per server error in Railway's logs, and a Railway monitor on `/api/health` |
