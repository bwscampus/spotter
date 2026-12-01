# Build progress: the StatCast rebuild on `testrun2`

## Where we are

| Step | Status |
|---|---|
| Plan | Approved by Jed, Nov 30, 2026, with three changes (all folded in below) |
| Step 0: housekeeping and docs | Merged (PR #62) |
| Phase 1: tokens and shared components | Merged (PR #63) |
| Phase 2: GameBoard and LBox on the live pipeline | Merged (PR #64) |
| Phase 3: website pages | Merged (PR #65) |
| Phase 4: auth | Merged (PR #66) |
| Phase 5: onboarding (`/setup`) | Merged (PR #67) |
| Phase 6: Home | Merged (PR #68) |
| Phase 7a: teams list and team page | Merged (PR #69) |
| Phase 7b: the four-step upload | In review (this PR) |
| Phase 8: games | Not started. Waits for Jed's "next" |
| Phases 8 to 10 | Not started |

A new session should read this file first, then `docs/SPEC.md`, `docs/DESIGN_HANDOFF.md` and the design files for the phase it is on.

## Still open (ask Jed; don't decide)

- **Safari.** Not tested: nothing in this session can drive Safari, and the browser tests run Chromium only. So Safari and Firefox are still sent to `/use-chrome` for the live board and the mic check, and that page carries a `[PLACEHOLDER: TESTING]` line. Someone has to call a practice game in Safari by hand before the block comes off.
- **Board text size.** The board draws at 18px (the handoff's number). The calibration default Jed chose (378px for 10 cm, read from 3 ft) works out to about 23px. Which one a new account starts at is settled in phase 10 with the calibration page.
- **The old sound check saved "heard as" spellings** for names the mic got wrong. The new three-name mic check doesn't. Phase 8 (which replaces the old sound check page) needs Jed's answer: keep that, or drop it.
- **A guest in a booth has no "Leave booth" button** on the new board, and partner alerts say "A booth partner" because the booth doesn't carry names. Both come with the booth screens in phase 8.
- **Founder facts on the website.** The home page shows `[PLACEHOLDER]` for the founder's name, his note, and how long his board took per game. Jed has to write or confirm them.
- **What the shared game log keeps.** The handoff's copy says "player names replaced by numbers". The code (`lib/log/scrub.ts`) keeps last names, because a missed name can't be found without them, and replaces first names and school names with tags. The privacy policy says what the code does. The Recap and Settings copy (phases 9 and 10) need Jed's choice: change the words, or change what the log keeps.
- **Contact details.** The designs show `hello@` and `privacy@` at a placeholder domain. The pages use the one address the code already has (`CONTACT_EMAIL` in `lib/ui/site.ts`) for both. The reply time on Contact stays `[PLACEHOLDER: response time]`.
- **"Coming soon" sports.** The design's home page lists soccer, softball, lacrosse and water polo as coming soon. The spec says those are hidden and offers nothing about when, so the sentence is left out.
- **Two `testrun2` settings Jed fixes after phase 10 (his choice, Dec 1):** the Resend key (below) and Google sign-in (next item). Remind him then.
- **Email on `testrun2` doesn't send (found Dec 1).** Railway's logs show Resend refusing both emails it was asked to send (`send_failed 401`, Nov 19 and Dec 1): the `RESEND_API_KEY` in testrun2's variables is wrong or revoked. Jed makes a new key at resend.com and pastes it into Railway himself (spotter project, testrun2, spotter service, Variables), checks `EMAIL_FROM` and `APP_URL` there, and deploys.
- **Google sign-in on `testrun2` (found Dec 1).** The button draws, but Google refuses the sign-in before anything reaches our server: its own request comes back 403 on `https://spotter-testrun2.up.railway.app` and not on `thestatcast.com`, with the same client ID on both. That is what Google does when a web address is not on the client's list. **Jed's to do:** in Google Cloud Console, APIs & Services, Credentials, open the OAuth client and add `https://spotter-testrun2.up.railway.app` under "Authorized JavaScript origins". No code change. If sign-in then says "not available right now", the `testrun2` environment is missing `GOOGLE_CLIENT_ID` (the server's copy of the same ID).
- **The board seat and the screen-size calibration are not columns yet.** Migration 0037 was planned to hold them. The seat still comes from the kinds of announcing picked in setup (`lib/board/seat.ts`), and calibration has no screen until Settings (phase 10), so both wait for that phase rather than sit unused.
- **`/onboarding/game` (the old "Set up your next game" walk-through) is still there.** The old Home and Games pages link to it. It goes when Home is rebuilt (phase 6) and Games (phase 8).
- **"You already have an account" on sign-up (W-SignUp-Exists) is not built**, on purpose. Saying it would let anyone type an address and learn whether it has an account, which the security standard forbids (AUTH-7) and today's sign-up is written to prevent. Instead everyone goes to "Check your email", and an address that already has an account gets an email saying so. Jed can overrule this; it is a real trade between friendliness and privacy.
- **Sign-up still gives a careful observer a way to tell a new address from one that has an account**, as it did before this rebuild: a new address is signed in at once (a cookie is set) and its email takes a moment to send; an existing one gets neither. It is limited to five tries an hour per network and recorded as a Low gap (`docs/SECURITY-GAPS.md`, AUTH-7). Closing it fully means a new account is not signed in until it opens its confirmation link, which changes today's "look around while you wait". Jed to decide.
- **Google's button is Google's own**, not the design's drawing of one: Google draws it in its own frame and doesn't allow another look. It is 40px tall, the tallest Google offers, so it is the one control under 44px.
- **A wrong address at sign-up can't be fixed by the person**: the account already exists under the typo. "Check your email" says to write to us. Changing an account's email is not in any design.
- **A test message may have been emailed** to the contact address on Nov 30 while the contact form's screenshots were first taken (from "coach@example.com", about a roster photo). Whether it went depends on `.env.local` having an email key, which I can't read. The browser tests now start the server with no email provider, so it can't happen again.
- **Commitment** is a roster field in the spec and appears in no design.

## Context

Every screen of the app is being rebuilt from the finished "Scorebook" designs, as a website used in a normal Chrome or Edge tab (no installable app). The matching engine, Deepgram stream and mic code stay exactly as they are; a new board plugs into them. The work is 10 phases, one pull request each into `testrun2`, and I stop after every PR until Jed says "next".

## What I read

- `CLAUDE.md`, the Nov 30 `SPEC.md` (Jed pasted it during planning), the pasted handoff, the whole repo (live path, routes/server/schema, styling/tests/CI), and all 170 design files.
- The repo had no `design/` folder. I read the designs from the canvas link in the handoff and committed them to `design/canvas/project/` in Step 0 (including `SBBox`, which the board's sheet view uses).
- This session runs on Fable 5.2, not Opus 5.5. Fine for planning and for phase 2.

## Step 0: housekeeping and docs, no app code

One small PR into `testrun2`, then I stop and wait for "go" on phase 1.

1. **Security patch: already merged** (PR #61, Nov 30). I only delete the `next-security-upgrade` branch and its local worktree.
2. **`foundation` has one commit `testrun2` lacks:** `9d5f8e3` "Keep other sessions' worktrees out of lint and typecheck". I carry it into this PR, then delete `foundation`. (Jed: carry it over.)
3. Add `docs/SPEC.md` (the Nov 30 text), `docs/DESIGN_HANDOFF.md` (the pasted handoff), `docs/BUILD_PROGRESS.md` (this plan).
4. Commit the current design files to `design/canvas/project/` (about 140 files, 1.2 MB; old explorations left out). (Jed: yes.)
5. Move `docs/UI_STYLE.md` and `docs/CARD_SPEC.md` to `docs/legacy/`. `CLAUDE.md` has no rules citing them, so nothing is deleted there; about 40 code comments and tests cite them and get fixed as each file is replaced.
6. Update `CLAUDE.md` and `.claude/agents/reviewer.md` where this build changes the rules: designs live in `docs/DESIGN_HANDOFF.md` + `design/canvas/`; one PR per phase; the scrubbed log is opt-in.

## Rules I follow in every phase

- **Checks before and after:** `npm run check`, `npm run build`, `npm run test:db`, `npm run test:e2e`, results reported. A phase isn't done if any fail.
- **Test database.** The prompt says `spotter-dev` through `.env.dev-db`. Tried in phase 1: that file sets no `DATABASE_URL`, so `npm run test:db` can't run against it, and I may not open env files to see what it does set. So the local runs use the in-memory PGlite database from `CLAUDE.md` ("Local database"), on port 55434 with both URLs passed on the command line, so nothing can fall through to the database in `.env.local`. On PGlite, `test/db/draftMigration.test.ts` can't run (it needs a second database); CI's Postgres 18 job runs it. To use `spotter-dev` instead, Jed would need to add its public `DATABASE_URL` and `MIGRATION_DATABASE_URL` to `.env.dev-db`.
- **Never edited:** `lib/matching`, `lib/deepgram`, `lib/audio`, `public/pcm-capture-worklet.js`. No new files in those folders (the checksum test fails on any).
- **Guard tests are ported, never weakened.** `test/cardPathIsolation.test.ts` and friends name the old card files; when the board replaces them, the same bans (no `await`, fetch, storage, layout reads or React setters before paint) are re-pinned on the new files.
- **Schema:** new numbered migrations only, starting at `0034` (no `0032`), through the `new-migration` skill. No table dropped.
- **Each PR:** reviewer agent, `/code-review`, the `production-standard` skill where it applies, screenshots at 1440 x 900 (website pages also at 390) under `docs/screens/phase-N/`, a plain-English summary with how to check by hand, `docs/BUILD_PROGRESS.md` updated.
- **Old screens** are deleted in the PR that replaces them, with a redirect in `next.config.ts` `redirects()` (it runs before the sign-in check).

## The 10 phases

### Phase 1: tokens and shared components
- **Change:** `app/globals.css` (new tokens beside the old ones; old ones go in phase 10), `components/appFont.ts` (add Plex Sans Condensed, widen Plex Mono), one Atkinson definition for board text.
- **Create:** `components/ds/` (Button, Band, Box, Toolbar, Table, Tag, Field + ErrorSummary, Segmented, Tabs, Modal, Toast, Skeleton, OfflineBanner, EmptyState), `components/layout/` (AppHeader, SiteHeader, SiteFooter), `app/dev/components/page.tsx` (admin only, via the unused `requireAdmin()`).
- **Motion:** 150 to 250 ms ease-out, off under `prefers-reduced-motion` (nothing handles that today).

**Built (phase 1 PR):**
- Tokens are all named `sb-` (Scorebook) in `app/globals.css`, beside the old ones: `bg-sb-paper`, `text-sb-ink`, `bg-sb-stamp`, `shadow-sb-hard`, `font-sb-cond` and so on. Every new screen sits inside one `.sb` wrapper, which turns on the fonts, the focus ring and the reduced-motion rule.
- `components/ds/`: Button, Surface (Band and Box), Toolbar, Table, Tag, Field, ErrorSummary, Segmented, Tabs, Modal, Toast, Skeleton, Delayed, OfflineBanner, EmptyState. `components/layout/`: AppHeader, SiteHeader, SiteFooter, Page (AppPage and SitePage).
- `/dev/components` shows all of it. It is admin only: anyone else gets "not found". An account becomes an admin only by the database owner, by hand: `update users set is_admin = true where email = '...'`.
- New pages turn the old header off by adding their path to `NEW_LOOK_PATHS` in `lib/ui/nav.ts`.
- Tests: `test/designSystem.test.ts` (tokens, contrast, real elements), `e2e/components.spec.ts` (modal focus, toasts, reduced motion, 44px targets, keyboard). Screenshots: `SCREENSHOTS=phase-1 npm run test:e2e -- screenshots` writes `docs/screens/phase-1/`.

**Where phase 1 differs from the design files, and why:**
- **Focus ring.** The design's ring is highlighter yellow alone, which can't be seen on paper (1.1:1). An ink ring is drawn outside the yellow one, so focus is visible on every background.
- **44px targets.** The segmented control (40px in the design), the account square (40px) and a toast's buttons (36px) are 44px, the rule's minimum.
- **Account square.** In the design it is a button that does nothing. It is a link to Settings.
- **Skip link.** Both page frames start with a hidden "Skip to the page" link for keyboard users. It isn't in the designs.
- **Toasts pause** while the mouse or keyboard focus is on them, so "Undo" can't vanish as someone reaches for it.
- **Plex Sans Condensed is not preloaded yet**, so it adds nothing to the old screens or the live screen. Phase 3 turns preloading on with the public pages.

### Phase 2: GameBoard and LBox on the live pipeline
- **Create:** `components/board/` (GameBoard, LBox, BoardTopBar, AlertStrip, StorylineRail, BoardToast, Roster/Schedule/Notes tabs), `lib/board/` (pure layout functions for F1 F2 F3 B1 B2 B3, alert priority, seat rules, the flip rule, the open/close writer), `lib/practice/` (Valley Ridge and Harbor Prep sample game), routes `/games/[id]/live`, `/games/[id]/mic-check`, `/setup/try`, `/use-chrome`.
- **How it plugs in:** `LiveScreen.tsx` keeps `handleResults` and `handleRemote` as they are. Today they call a small handle (`prepare`, `show`, `turnCard`) on the old card stage; the board implements the same handle. Every box and open overlay is rendered once, hidden, before the mic turns on. Opening a box only flips `hidden` and a few styles on saved elements. Both possession layouts are pre-rendered, so a flip is also a toggle. Taps join the same open list (through `lib/game/boothScreen.ts`), so "3 open, X closes the newest" lives in one place.
- **Decided with Jed:**
  - **Top bar** adds an "End game" button (asks first, then the recap) and a separate "Game" menu button (Mic, Booth, Refresh rosters).
  - **Transcript** stays as one thin footer line under the board.
  - **Auto-flip** happens after three names in a row that aren't on the units showing. The first two open as pop-ups stacked in the board's top-right corner (never over the storylines rail).
  - **Mic check** runs three names from the game's rosters, each waiting for Next or Retry. It is optional: "Start in this window" and "Go full screen and start" are always there.
  - **Hockey, volleyball, baseball** use the number lookup (B1 layout), labeled "H1 Number lookup" for hockey.
  - **Default size** 378 px for 10 cm at 3 ft; nothing on the live board under 18 px.
  - **Storyline headlines are the biggest text on the board. This is a product rule.** A headline is never smaller than the pronunciation in an open box. If the pinned storylines (up to 8) don't all fit at that size, the rail shows as many as fit and a "+N more" line. They are never shrunk to fit. How many fit is worked out before the mic turns on, not on the live path.
  - **An open box always shows both its scoring and its regular stat lines.** A scoring word only puts the scoring lines first.
- **Delete:** `components/NameDisplay.tsx`, `PlayerCard.tsx`, the card geometry in `lib/cards/` only they use, `components/panel/`, `app/live/`, `app/games/sound-check/`. Every `animate-pulse` on the live screen goes.
- **Storylines rail** shows its empty state for real games until phase 8; practice uses sample storylines.
- **Safari:** I test capture in Safari on this Mac if I can drive it, and report. Until confirmed, Safari and Firefox go to `/use-chrome` for the live board and mic check only. `lib/messages.ts` and `lib/game/browserSupport.ts` copy updated.
- **Playwright:** the nine tests in the prompt; the existing `practice-game` spec re-pointed at the new board (same audio, same expected players).

**Where every current live feature goes**

| Today | New home |
|---|---|
| Too quiet banner | Alert strip "Too quiet", [Mic settings] |
| Mic stopped | Alert "Mic disconnected", [Choose mic] |
| Reconnecting / speech down / failed | Status dot + reconnect banner |
| "Not hearing" alarm and tone | Alert strip (tone kept) |
| Idle stop (20 min quiet, 5 h) | "Not listening" alert with the reason |
| Wake lock | Alert "Screen may sleep" |
| Partner joined / left / removed | Partner alerts; the host ending the game goes to the recap |
| Cards from partners' mics | Same boxes, same path |
| Roster updated mid-game | Alert "roster updated"; Refresh in the Game menu |
| Not listening (dimmed stage) | Status + alert; boxes stay readable and tappable |
| Scoring-keyword cue | Open box shows both kinds of lines; the cue puts scoring first |
| Device picker, room/headset, boost | Game menu → Mic; also the mic check |
| Booth code and remove-guest | Game menu → Booth |
| Missing Deepgram key | Alert strip, Listen disabled |
| Level meter | Mic check and Mic menu; "no signal" folds into the alerts |
| Transcript line | Thin footer line |
| End game | Its own top-bar button |
| End-game feedback card | Stays until phase 9 moves it to the recap |
| Share-log toggle | In the Game menu for now; moves to the recap (phase 9); default flips in phase 3 |
| Key S (swap scoring and regular stats) | Not needed: both always show |
| Keys 2 and 3 | Kept: close the second-newest and the oldest open box, as a wrong match, like today |
| Keys 1 and P | Removed: 1 only repeated X; P's team panel is replaced by the tabs |
| Team panel | Roster and Schedule tabs |
| Full screen | New labeled button (did not exist) |

**Built (phase 2 PR):**
- **The board.** `components/board/GameBoard.tsx` draws every box, every open overlay, both football possession layers and the corner pop-ups once, hidden, before the mic turns on. `components/board/boardWriter.ts` is the only thing that runs when a name is heard: it flips `hidden` and a few `data-` attributes on elements it found at the start. It never asks React to draw, never waits, never reads storage or the network.
- **How it plugs in.** `components/live/LiveScreen.tsx` still has `handleResults` (this mic) and `handleRemote` (a partner's mic) with the same shape. Where they used to call the old card stage they call the board. `test/cardPathIsolation.test.ts` holds the same bans on the new files.
- **Pure rules, each with unit tests (`test/board.test.ts`):** `lib/board/layout.ts` (F1 F2 F3 B1 B2 B3 and the number-order fallback), `flip.ts` (three names in a row), `alerts.ts` (which alert wins), `positions.ts`, `seat.ts`, `boardPlayer.ts`, `boardGame.ts`, `teamColor.ts`.
- **Routes.** `/games/[id]/live` (the board), `/games/[id]/mic-check` (three names, optional), `/setup/try` (the practice game: Valley Ridge at Harbor Prep, made-up players), `/use-chrome`. `/live` now sends you to the running game's board, or to Games.
- **Keys.** X closes the newest box, 2 the second newest, 3 the oldest (the second one when only two are open), Tab flips possession. 1, S and P do nothing. On a football board Tab is the flip key, so a keyboard moves between the board's controls backwards with Shift+Tab; Tab is the browser's again on the other tabs and while the Game menu is open.
- **Taps** go through the same list as voices (`BoothScreen.fromTap`), so "three open, a fourth closes the oldest" lives in one place.
- **Deleted:** `components/NameDisplay.tsx`, `components/panel/`, `components/live/` ConnectionStatus, ListenButton, BarMenu, MissingKeyBanner, PanelSwitch and StageRow, `lib/panel/` fit, fits and layout, `lib/game/panelSetting.ts`. Every `animate-pulse` on the live screen is gone.
- **Tests:** `test/board.test.ts` (38), `e2e/board.spec.ts` (12: taps, three open, X and 2, old keys dead, Tab, same surname, no animation, nothing under 18px, full screen, practice ticks, a recorded call opening boxes and flipping the ball, Safari sent to `/use-chrome`), and `e2e/practice-game.spec.ts` re-pointed at the new board with the same recording. Screenshots: `SCREENSHOTS=phase-2 npm run test:e2e -- screenshots` writes `docs/screens/phase-2/`.

**Not done in phase 2, and where it goes:**
- **Sheet mode** (the printable version of the board) is **not built**. It was on the phase 2 list. It only appears on the preview page, so it is built with that page in phase 8.
- **Safari** is untested (see "Still open").
- **No "before" screenshot** of the old live screen was taken before it was replaced. The old screen can be seen on `v1`.
- **Kept on purpose, deleted later:** `components/PlayerCard.tsx` and the card sizing in `lib/cards/` (the old Cards preview still uses them until phase 7); `lib/panel/leaders.ts`, `view.ts`, `types.ts` (the storyline engine in phase 8 starts from them); `app/games/sound-check/` (its redirect comes with the games screens in phase 8).
- **Old-look pieces still showing:** the mic controls inside the Game menu (their text is smaller than the board's 18px), and the end-of-game feedback card (phase 9 moves it to the recap).
- **Alert copy is general where the handoff names things:** "Rosters updated." rather than which roster and which player, and "A booth partner" rather than a name. The booth and the refresh don't carry those yet (phase 8).
- **The storylines rail is empty for real games** until phase 8. A player's first fact shows as a red tag in his open box, and every fact is in the Notes tab.
- **The `production-standard` skill is not installed in this session**, so it wasn't run. Phase 2 adds no route handler, no database change and no new env var; the new pages read the game through the owner-scoped repos already there.

**Where phase 2 differs from the design files, and why:**
- **Top bar** has an End game button and a Game menu (Jed's decision). To keep it on one row at 1440, the game's title shortens with "…".
- **Corner pop-ups.** A named player who isn't on the units showing opens in the board's top-right corner. The third such name in a row flips the ball (Jed's decision; the design flips at once).
- **An open box can cover its neighbours** (the design's overlay is wider than a box). The newest is always on top. The spec says an open box "never covers another open box"; open boxes can still overlap when they sit side by side. Flagged for Jed.
- **At 18px on a 1440 x 900 screen, a full football board (F1) is a little taller than the window** when an alert strip is showing. The board area scrolls; nothing shrinks.
- **Key caps and the alert icon** are 18px (15px in the design), to keep the 18px floor.
- **The practice progress bar** doesn't animate; it is a count ("2 of 3 opened").
- **"Number fourteen" opens #14 and #40.** That is the untouched matcher showing both when "teen" and "ty" sound alike. The practice rosters have both numbers.

### Phase 3: website pages
- **Create:** `/` (new Home), `/how-it-works`, `/demo`, `/contact` (form + `POST /api/contact`, rate limited, sent through Resend), `/privacy` and `/terms` (one `LegalPage` template, sticky contents), new `not-found`. `lib/demo/webSpeech.ts`: a small adapter that turns browser speech text into the same matcher input; nothing from it touches Deepgram. Tap-only fallback. Phone: the laptop-width board with sideways scroll.
- **Legal copy:** providers named from the code (Railway, Deepgram, Resend, OpenRouter, Google sign-in, our own analytics); accounts are for ages 13 and up; entity, address, domain, dates and the exact under-18 terms stay `[PLACEHOLDER]` for a lawyer.
- **The "about 15 minutes" sentence is removed** from sign-up and the demo bar.
- **Migration (moved to phase 4, as 0035):** sign-up source saved once on the account (landing, demo, how-it-works, plus cleaned UTM codes). Ports the idea of `e839b70`, and must run cleanly on `testrun2`'s database, which already applied the old `0032`.
- **Migration 0034:** the scrubbed log becomes opt-in now, because this is where the website first promises it. Today it is on by default in four places (`called_games.share_log` default, `insertDraft`, `GameSetup`, the live menu). All four flip, and existing drafts are set to off.
- **Promises verified here:** audio never stored; files read then deleted; log opt-in. I show the code path for each.
- **Delete:** old `app/page.tsx` landing, `PublicPage`, `PublicFooter`.

**Built (phase 3 PR):**
- **The pages.** `/` (Home), `/how-it-works`, `/demo`, `/contact`, `/privacy`, `/terms` and "page not found", from W-Home, W-How, W-Demo, W-Contact, W-Legal and W-404. Each is small parts in `components/site/`, inside `SitePage`. The old landing page, `PublicPage`, `PublicFooter` and the old public bar are deleted.
- **The demo board** is the real `GameBoard` and the real matcher on the made-up practice teams (`components/site/useDemoBoard.ts`). A tap opens a box; so does a name, heard by the browser's own speech recognition and turned into the shape the matcher expects (`lib/demo/webSpeech.ts`). It never touches Deepgram, asks for no token, keeps nothing and sends nothing. On the home page it opens a box every few seconds until the visitor touches it (never with reduced motion).
- **Contact** is a form that emails us through Resend (`POST /api/contact`): same-origin only, five an hour per network, every typed character escaped, nothing stored, nothing typed in a log line. No copy goes to the visitor.
- **Legal pages** share one frame (`components/site/legal/LegalPage.tsx`) with a contents list that stays in view. The words say what the code does today; every fact nobody has given is a `[PLACEHOLDER]`, and both pages say a lawyer hasn't read them.
- **Migration `0034_share_log_opt_in.sql`:** the shared game log is off unless the announcer turns it on. The column's default, every draft still being set up, a booth guest's game (`booth_join()`), `insertDraft` and the setup screen all changed together.
- **Sections rise in** as they scroll into view (220 ms), only when motion is welcome (`RiseOnScroll`).
- **Signed in?** `/` still sends you to your own Home. The other public pages show "Go to your home" in place of "Sign in" and "Try it free".
- **"Try it free"** goes to `/sign-up?from=landing` (or `how`, `demo`, `header`). Until phase 4 builds sign-up, `next.config.ts` forwards `/sign-up` and `/sign-in` to today's `/login`, and the `from` word stays in the address.
- **Tests:** `test/site.test.ts` (36: what the pages promise, the speech adapter through the real matcher, the contact form and its route), `e2e/site.spec.ts` (18), opt-in checks in `test/db/drafts.test.ts` and `test/db/booth.test.ts`. Screenshots: `SCREENSHOTS=phase-3 npm run test:e2e -- screenshots`.

**The three promises, and where the code keeps them:**
- **"Audio is never stored."** The mic feeds one thing: Deepgram's live socket (`lib/audio/useMicrophone.ts` into `lib/deepgram/useDeepgramStream.ts`). There is no recorder, no upload of audio and no audio column anywhere; Deepgram is sent `mip_opt_out`. The demo uses the browser's own recognition and StatCast receives nothing from it.
- **"Files are read, then deleted."** The extract routes parse an upload in memory and return rows; nothing writes a file or logs its text (CLAUDE.md, "Never store an uploaded file"). Phase 7 adds a test that fails if those routes gain a file write.
- **"Game logs are off by default."** Migration 0034 and the app defaults above; `test/db/drafts.test.ts`, `test/db/booth.test.ts` and `test/scrub.test.ts` hold it.

**Website words that wait on later phases (check each at the launch check, phase 10):**
- "Print it as a sheet" (How it works, step 3) and "Print a sheet as a backup" (Terms): the sheet is built in phase 8.
- The recap in How it works, step 5 (names spotted, storylines used, the rating, flagging a wrong fact): phase 9.
- Contact and Terms say to email a wrong fact. When phase 9 adds "Wrong fact?" to the recap, change both back to the design's words.
- "Each one says which upload it came from" (storylines): phase 8.

**Moved out of phase 3:**
- **Sign-up source** (which page brought an account in) is saved in **phase 4**, with the sign-up screens it belongs to. Phase 3 only puts `?from=` on the links. So the opt-in migration took the number 0034, and sign-up source will be 0035.

**Where phase 3 differs from the design files, and why:**
- **Chrome or Edge, never Safari**, and one "What do I need?" answer (the design had two that disagreed).
- **Founder facts are placeholders**, including "about 2½ hours a game".
- **"About 15 minutes" is gone** from the demo's bottom bar (Jed's decision).
- **Storyline sources name the team and the day** ("Valley Ridge stats, Nov 29"), not a file: file names are not kept (Jed's decision). "Each one names the file it came from" became "says which upload it came from".
- **Contact "sent"** says "I'll reply to (your address)", not "a copy went to" it. "Say so in the subject" became "in your first line": the form has no subject.
- **Privacy's short version** says first names and school names are taken out and last names stay, because that is what the scrub does.
- **Accounts are for 13 and older** (Jed's decision; the design said adults).
- **The home page's template tabs** use the shared tab component's keys (arrows move between them).
- **On the demo board, buttons are never under 44px tall** even though its text is smaller than the live board's. On the live board (18px and up) nothing changed.
- **A visitor who isn't signed in never sees "page not found"** for a made-up address: any address that isn't public goes to sign-in first, as before. The new not-found page is what a signed-in account sees.

### Phase 4: auth
- **Create:** `/sign-in`, `/sign-up`, `/forgot-password`, `/check-email`; restyle `/reset-password` and `/auth/verify` in place (emailed links keep working). One `AuthCard` component for all modes and errors.
- **Rules (Jed):** 5 wrong tries, then a 15-minute lockout; reset links 30 minutes; new passwords 10+ characters (existing shorter ones still sign in). Confirmation links stay 24 hours.
- **Migration 0035:** sign-up source (moved here from phase 3). **Migration 0036:** `signin_lockouts`, keyed by a hash of the email so unknown emails behave like real ones. Google sign-in and password reset are never locked.
- **Redirects:** `/login` → `/sign-in`, `/login?mode=signup` → `/sign-up`. Sign-up goes to `/setup` (once phase 5 builds it), sign-in to `/home`.
- **Playwright:** one test per error state.

**Built (phase 4 PR):**
- **Six screens in one card** (`components/auth/AuthCard.tsx`): `/sign-in`, `/sign-up`, `/forgot-password`, `/check-email`, and the two pages emailed links land on, `/reset-password` and `/auth/verify`, restyled where they are. The old `/login` page, `LoginForm`, `ResetPasswordForm` and `SignIn` are deleted.
- **The pause after wrong passwords** (`lib/server/lockout.ts`, migration `0036_signin_lockouts.sql`): five wrong tries in a row pause password sign-in for that address for 15 minutes. The screen says how many tries are left, then counts down. It counts by a hash of the address whether or not the address has an account, so neither the count nor the pause says who has one. Google sign-in and password reset are never paused, and a reset or a right password clears the count.
- **New passwords need 10 characters** (sign-up and reset). A shorter one set before still signs in. **Reset links last 30 minutes** (they were an hour); confirmation links still last 24 hours, and each screen says its own.
- **Where an account came from** (migration `0035_signup_source.sql`, `lib/auth/signupSource.ts`): the word on the "Try it free" link (`landing`, `how`, `demo`, `header`, `not_found`, `booth`, or `direct`) and any campaign codes on the sign-up address, saved once on the account. Codes only: a word from the list, and campaign words of letters, digits, dot, dash and underscore.
- **"Check your email"** gets the address from this tab's own storage, never from the address bar. Resend waits a minute.
- **`/login` forwards** to `/sign-in`; `/login?mode=signup` to `/sign-up`; `/login?error=recovery` to `/forgot-password?expired=1`. A booth invite's `next` rides along. Everything that used to send people to `/login` now sends them to `/sign-in`, including the "you already have an account" email.
- **The "Confirm your email" strip** across the top is in the new look, and stays off "Check your email" and the confirm page.
- **Tests:** `test/authScreens.test.ts` (17: the screens' words and numbers are the server's), `test/emailAuth.test.ts` (the pause, 10 characters, 30 minutes, sign-up source through the routes), `test/db/authRules.test.ts` (7, the SQL on a real database), `e2e/auth.spec.ts` (14, one per state). Screenshots: `SCREENSHOTS=phase-4 npm run test:e2e -- screenshots`.

**Where phase 4 differs from the design files, and why:**
- **No "account exists" state**, and **Google's own button** (both in "Still open").
- **"About 15 minutes" is gone** from the sign-up card (Jed's decision). It says "Free while we launch."
- **Check your email says 24 hours for a new account** and 30 minutes for a reset; the design said 30 for both.
- **After sign-up, "Continue for now"** lets a new account in before the address is confirmed, as today: uploads and the live board wait for the confirmation.
- **The list beside the card** says "First names and schools taken out" for game logs (what the code does), and shows the contact address the code has.
- **Sign-up goes on to Home**, which sends a new account to today's `/onboarding`. Phase 5 builds `/setup` and points it there.
- **UTM codes are saved only when they are on the sign-up address itself.** A visitor who lands on the home page with campaign codes and then clicks "Try it free" keeps the page word (`landing`) but not the codes. Carrying them would mean storing them in the visitor's browser; not built.

### Phase 5: onboarding (`/setup`)
- **Create:** `/setup/about`, `/setup/template`, `/setup/try` (shell around phase 2's practice board), `/setup/done`.
- **Migration 0037:** setup's choices: the name to use, the default template for football and basketball, basketball's home side (default **right**). The seat and calibration columns wait for Settings (phase 10).
- **Redirects:** `/onboarding` → `/setup`. `/onboarding/game` and `components/onboarding/` go with the screens that still use them (phases 6, 8 and 10).
- The five sports in SPEC section 1 can be picked; the rest are "coming soon".

**Built (phase 5 PR):**
- **Four steps** at `/setup/about`, `/setup/template`, `/setup/try` and `/setup/done`, in one frame (`components/setup/SetupFrame.tsx`) with the progress across the top. `/setup` goes to the first. A new account's first page is `/setup` (it was `/onboarding`, which now forwards there).
- **About you:** a name, the five launch sports, the "coming soon" sports (tapping one is saved, so we know what to build next), one more sport typed in, and the five seats. Continue needs at least one of the five sports; Skip for now goes on with nothing said. Either one marks setup as started, so the account isn't sent back.
- **Template:** three boards for football and three for basketball, a tab per sport picked, and the real board beside them drawn in the one chosen, on made-up teams. An account that picked only ice hockey, volleyball or baseball is told its board is the number lookup.
- **Try it:** the practice board from phase 2, now under setup's bar, in the sport and template just chosen. Basketball has its own made-up teams (Valley Ridge at Mesa Verde, `lib/practice/basketballPlayers.ts`).
- **Done:** what was chosen, "Add your first team" and "Go to Home". No game is made here.
- **Migration `0037_setup_choices.sql`:** `display_name`, `football_template`, `basketball_template`, `court_home_side` (right by default) on `users`. `PATCH /api/me/profile` saves them: the session's own account only, four allowed keys, each from a short list.
- **The live board now uses the account's own template and home side** (`/games/[id]/live`), so the choice in setup is real.
- **Deleted:** `app/onboarding/page.tsx`. `components/onboarding/AboutYou.tsx` stays: Settings and the booth join still use it until phases 10 and 8.
- **Tests:** `test/setup.test.ts` (20), `test/db/setup.test.ts` (5), `e2e/setup.spec.ts` (7). Screenshots: `SCREENSHOTS=phase-5 npm run test:e2e -- screenshots`.

**Where phase 5 differs from the design files, and why:**
- **Five sports can be picked, not three.** The design lists volleyball and baseball as coming soon; the spec offers them (conflict 9). Water polo joins the coming-soon list, as the spec has it.
- **"Another sport?" is a typed box** under the coming-soon chips: the spec asks for "Other" free text and the design has none.
- **The seats are the five kinds of announcing** (as the database has them), mapped to the board's three seats.
- **The practice board is 18px**, like the live board, not the design's 16px.
- **The Done page's BROWSER row says which browser this really is**, and says to switch if the live board won't run in it. The design always said "Chrome on a laptop · OK".
- **"That's it. Set up your real game."** is what the practice rail says when three names are open, in setup too, where the button under it reads "Finish setup".
- **In Safari, Firefox or on a phone, the Try it step says practice needs Chrome or Edge on a laptop** and offers Finish setup, instead of sending the visitor to `/use-chrome` mid-setup. The live board's own pages still send them there.
- **Setup can be opened again** by an account that has finished it (the address still works). Settings is where changes are meant to be made from phase 10.

### Phase 6: Home (`/home`)
- New-user checklist + "What you need on game night"; returning view (next game with prep status, upcoming, teams, last game). **Delete:** `CurrentGame`, `NextGame`, `HomeTeams`.

**Built (phase 6 PR):**
- **Home has two views** (`app/home/page.tsx`, `components/home/`, rules in `lib/home/home.ts`). Until the first real game is called: a six-step checklist ("Get ready for your first game."), each step done or not from the account's own teams and games, with what game night needs, what to upload, upcoming games, practice and "join a partner's booth" beside it. After that: the next game and what is left to do for it, the games to come, the teams and the last game.
- **The next game** shows its date and how far off it is, both teams on their own colours, the board it will open in (the account's choice from setup), rosters and stats, missing pronunciations with a link to the team to fix them, and the mic check. **Start game** makes the game in this browser and opens the mic check (Jed, Nov 30); Open game goes to today's game setup.
- **A game still open in this browser** is offered first, with "Back to the board".
- **The team list now reads each team's colour and how many players have no pronunciation** (`listRosters`).
- **The app header fits a phone:** the places wrap under the name, 44px tall.
- **Deleted:** `components/game/CurrentGame.tsx`, `NextGame.tsx`, `HomeTeams.tsx`.
- **Tests:** `test/home.test.ts` (14), `e2e/home.spec.ts` (6). Screenshots: `SCREENSHOTS=phase-6 npm run test:e2e -- screenshots`.

**Where phase 6 differs from the design files, and why:**
- **No storylines row, no Preview board button, no game time, no CIF round.** None of them exist yet: storylines, the preview and the game's time and title come with the games screens in phase 8.
- **"Rate it" on the last game is "Past games".** Rating a game after the fact is the recap, in phase 9; the last game says "Rated 4 of 5" or "Not rated".
- **"Check pronunciations" is done only once both teams are in** and none of their players is missing one.
- **"Create the game" no longer says "review the storylines"**, which can't be done yet.
- **"Open" on an upcoming game goes to today's game setup** (`/games/new?draft=`), which phase 8 rebuilds.
- **"Joining a partner's booth?"** is a link under the new-user column and in the empty upcoming list: the old Home had "Join a game", and the design has no place for it.
- **A game set up but never started, whose date has passed,** stays under Upcoming games marked "DATE PASSED", as the old Home kept it. The top then says one has passed.
- **Dates on Home are the browser's own**, not the server's, so a game called at 8 pm Pacific shows that day.
- **The open game's "End it" button is gone from Home.** A game is ended on its board, where the recap will follow.

### Phase 7: teams
- **Create:** `/teams`, `/teams/new`, `/teams/[id]/upload`, `/teams/[id]` (Roster, Stats, Schedule, Games tabs), `components/teams/upload/` (the four steps, embeddable as a side panel).
- **Reuse:** `lib/rosters`, `lib/stats`, `lib/schedule`, the extract routes and their spend caps, `lib/rosters/reviewPlayers.ts` and `lib/stats/matchStats.ts` for the four flags. Saving with unchecked flags is allowed.
- **Limits (Jed):** 10 files, read one at a time; PDFs up to 20 MB (today 10); the 10-page cap and the $8-a-day cap stay.
- **Migration 0038:** `roster_players.starter`. **No upload file names are stored** (Jed): source tags read "from Harbor Prep stats, Nov 29", built from dates already saved.
- **Proof of "read, then deleted":** a written walk-through of the upload path, plus a test that fails if those routes gain a file write or log content. There is no Sentry in this repo.
- **Redirects:** `/teams/[id]/cards` → `/teams/[id]`, `/stats` → `?tab=stats`, `/schedule` → `?tab=schedule`. **Delete:** `RosterEditor`, `ImportPanel`, `StatsImport`, `CardsPreview`, `TeamsTable`.

**Split in two (Jed, Dec 1):** 7a is the teams list and a team's page; 7b is the four-step upload, after which the old editor goes.

**Built (phase 7a PR):**
- **`/teams`** (`app/teams/(list)/page.tsx`, with its skeleton in `loading.tsx` there so it covers only the list; `components/teams/TeamsList.tsx`): search by school, a sport filter (only the sports the account has), and a table of team (in its colour), sport, players, last updated, how many games use it, and "Needs a look" (no players, missing pronunciations, no stats yet). Each row has Update. A new account gets "No teams yet" with Add team; a search that matches nothing says so, with Clear search.
- **`/teams/[id]`** (`app/teams/[id]/page.tsx`): a header in the team's colour, and four tabs, each its own address (`?tab=`), so Back works:
  - **Roster:** every player, with All / Missing pronunciation. A pronunciation is typed in place and saved as you type (0.7 s after the last key, on leaving the box, and on leaving the page with a save waiting), with Saving… / Saved / Not saved beside it. Two ways to say a name go in one box with a comma, as in the old editor's "Also said as" box; both reach the matcher. A row being typed in doesn't disappear from "Missing" until the filter is picked again.
  - **Stats:** the season stats (football a category at a time: Passing, Rushing and so on; basketball one table; baseball the saved lines), "as of" the stats date. A blank is a number the upload didn't have; nothing is filled in.
  - **Schedule:** every game in date order, played or not, with result, score, home/away/neutral, league, the record, and NEXT on the first one still to come (by the browser's own date).
  - **Games:** the games that use this team, with SET UP / LIVE / CALLED and Open.
  - **Upload new files** goes to the upload; **Delete team** asks first and says how many players go with it and how many games use it.
- **The header** reads "N PLAYERS · UPDATED <day>". The list shows grey skeleton rows if it takes more than 300 ms to load (the team page has none: a skeleton there streams the page, and another account's team would answer 200 instead of 404).
- **`PATCH /api/rosters/[id]/players/[playerId]`** sets one player's pronunciations from the box (200 characters at most), only on the signed-in account's own team (another's is a 404).
- **Redirect:** `/teams/[id]/cards` → `/teams/[id]`. The old team editor moved to `/teams/[id]/upload` unchanged, until 7b replaces it.
- **Deleted:** `app/teams/[id]/cards`, `components/cards/CardsPreview.tsx`, `components/PlayerCard.tsx`, `components/measureBigLine.ts`, `components/stageFont.ts`, `test/playerCard.test.ts`. `lib/cards/` `factLayout`, `statLayout` and `bigLine` stay: the live board's scoring cue uses them.
- **Tests:** `test/teams.test.ts` (11), `test/db/teams.test.ts` (owner scoping on every read and on the pronunciation route), `e2e/teams.spec.ts` (6). Screenshots: `SCREENSHOTS=phase-7 npm run test:e2e -- screenshots`.

**Where phase 7a differs from the design files, and why:**
- **No Starter column.** It needs migration 0038, and saving a roster today deletes and re-adds every player, which would wipe it. It comes with the new upload in 7b, which saves players in place.
- **`/teams/new`, `/stats` and `/schedule` keep the old look** until 7b (upload) and phase 8 (setup links to them). Their redirects come then.
- **No Note column on the schedule** (nothing stores one), and neutral site and league are kept (conflict 16).
- **"3 uploads" and file names in the stats source are left out**: no upload record and no file names are kept (Jed). The Stats tab says "as of" the stats date.
- **The sport filter lists only the sports the account has teams in**, not a fixed All / Football / Basketball / Ice hockey: a sport with no teams would only ever show "No teams match".
- **"Unmatched names" isn't a Needs-a-look tag**: stats that matched no player aren't kept after the upload. 7b's flags panel shows them while uploading.

**Jed's answers for 7b (Dec 1):**
- **What each file is:** guessed from its name ("HP_stats.xlsx" is stats, "schedule" or "results" a schedule, anything else a roster), with a Roster / Stats / Schedule picker on each file to change it. No extra AI call.
- **"Add it as Mesa Verde"** on the different-team alert is left out for now: the alert offers "Remove that file" and "It's Harbor Prep, use it". The other team is added with "Add the other team" after saving.
- **The matcher's other safety checks** (names that sound like everyday words, look-alike names, linemen) are applied quietly, as before, with nothing to click. Names the reader wasn't sure of show as a fifth check.

**Built (phase 7b PR):**
- **`/teams/new` and `/teams/[id]/upload`** (`components/teams/upload/`, rules in `lib/upload/`), in four steps:
  - **Drop:** school, sport, up to 10 files of up to 20 MB each, or a pasted table. Each file shows its type, size and what it holds. A file over 20 MB, or one nothing here reads (an old .xls, a Word file), is refused before anything is sent. The upload consent (audit M5) is asked here until the account has given it.
  - **Reading:** the files are read one after another, rosters first, then stats (matched against the rosters just read), then schedules, with three phases and a bar that moves by files done. Cancel goes back. A file that fails sends the announcer back to Drop with the design's message and the reader's reason; the files that did read aren't read (or paid for) again.
  - **Review:** every player in an editable table (number, names, pronunciation, position, grade, height, Starter), with All / Needs a look / No pronunciation, and the checks panel: NOT ON ROSTER (with the likely match, "Add as a new player", "Leave him out"), SAME NUMBER, NO STATS, TEAM NAME (a JV sheet on a varsity team), CHECK NAMES (fifth, above) and SCHEDULE (rows with no date or opponent, left out). A sheet that looks like another team's is held back above the table until it's removed or used. Saving with checks open is allowed.
  - **Saved:** the team in its colour, players, with stats, pronunciations and games on the schedule, and Add the other team, Back to game (from game setup) and View team.
- **Updating a team** starts from its saved players. A stats sheet or a schedule can come alone. A new roster keeps every saved player's pronunciations, spotting setting, starter tick and stats (the old editor dropped the stats); a new stats sheet replaces the old numbers.
- **Stats and the roster save together**: the numbers ride on each player in the one `save_roster` call, so the old "save the roster, then read the stats again" step is gone. A schedule saves just after, to the team the save made.
- **The stats and schedule readers take the team being uploaded** (`lib/upload/sentTeam.ts`) instead of a saved team's id, so a sheet is read before anything is saved. The stats reader now also reads the team name the sheet's header prints, for TEAM NAME and the different-team alert.
- **Migration 0038:** `roster_players.starter`, saved by `save_roster`, carried to the board, which marks starters and lists them first (it used the stat leaders before, and still does when nobody is ticked).
- **PDFs up to 20 MB** (was 10). The 10-page cap and the $8-a-day cap stay.
- **Redirects:** `/teams/[id]/stats` → `/teams/[id]/upload` (game setup's "Update stats" goes there), `/teams/[id]/schedule` → `?tab=schedule`, `/onboarding/game` → `/home`.
- **Deleted:** the old team editor and everything only it used: `components/rosters/` (RosterEditor, ImportPanel, RosterImport, TeamImports, PlayerTable, StorylineImport, TeamColor, TeamsTable, DeleteTeamButton, LoadError, useUnsavedGuard), `components/stats/`, `components/schedule/`, `components/onboarding/GameWalkthrough.tsx`, `app/onboarding/game`, `app/teams/[id]/stats`, `app/teams/[id]/schedule`. `/api/storylines/extract` stays for phase 8's "Add from my notes".
- **"Files are read, then deleted":** `test/upload.test.ts` fails if the upload's routes or browser code gain a file write, a storage write, or a log line that could carry content.
- **Tests:** `test/upload.test.ts` (23), `test/statsRoute.test.ts` (3), starters in `test/db/teams.test.ts`, `e2e/upload.spec.ts` (4; the reading routes answer with made-up replies, `e2e/uploadFakes.ts`, so no test calls the AI reader). Screenshots: `SCREENSHOTS=phase-7b npm run test:e2e -- screenshots`.

**Where phase 7b differs from the design files, and why:**
- **A kind picker on each file** (Jed's answer above), and on the paste once something is pasted.
- **The upload consent** sits above Read until it's given: the design leaves it out, and the account must agree before its first upload (audit M5).
- **Every cell can be typed in**, as the design's "Click any cell to edit" says, not just the number and pronunciation the mockup draws as boxes.
- **Two more checks:** CHECK NAMES and SCHEDULE (above).
- **No embedded side panel yet.** The flow is built to sit in game setup's panel; phase 8 puts it there.
- **An old Excel file (.xls) is taken but refused with "Save it as .xlsx or CSV"**: the design's list accepts it, but nothing in the browser can read that format.
- **"Back to files" keeps the table.** Reading again with the same roster files keeps every edit; with other roster files the table is rebuilt and the pronunciations and starter ticks typed so far carry over by surname and number. Files already read aren't read (or paid for) again.
- **"ABOUT 20 SECONDS"** is worked out from the number of files (about 7 seconds each), and the bar moves by files done, not by time.

**Lost with the old editor, for Jed to decide where they go:**
- **Changing a team's colour by hand.** The colour now comes only from the roster read (the crest, or the school's colours). No screen in the designs edits it.
- **Facts under a player's name** ("Committed to Fresno State") are kept on every save but can't be typed anywhere until phase 8's storylines.
- **Typing a schedule by hand, and fixing a schedule row.** A schedule now only comes from a file; rows that can't be read are left out and listed.
- **The "Other info" import** goes with the editor; phase 8 brings it back as "Add from my notes".

### Phase 8: games
- **Create:** `/games/new`, `/games`, `/games/join`, `/games/join/[code]`, `/games/[id]/storylines`, `/games/[id]/preview`; `lib/storylines/` (pure functions with unit tests: milestones, leaders, streaks, recent form, series and common opponents, season highs, ranking, the 8-word limit, sources; top 5 pinned, up to 8 on the board); print stylesheet for the sheet.
- **"Add from my notes"** in Storylines review (Jed): today's AI "Other info" import is kept. The announcer pastes notes, `/api/storylines/extract` suggests storylines, each tagged "Your note", and the announcer approves them one by one. The 8-word limit applies on approval. It keeps today's spend cap and no-retention AI settings.
- **Migration 0039:** game time, site and template on `called_games`; `game_storylines` (pin, hide, edit, order, source); 6-character booth codes (old 4-character ones work until their games end).
- **Start** always opens the mic check, before game day too.
- **Redirects:** `/games/new/names`, `/games/details`, `/games/sound-check` → `/games`; `/games/booth/[gameId]` → `/games/[gameId]/live`; `/join` → `/games/join`; `/live` → the running game or `/games`. `/join/[token]` and `/booth-partner/[token]` keep their addresses, restyled.
- **Delete:** `GameSetup`, `NamesPage`, `BoothDraft`, `JoinGame`, `UpcomingGames`, `PastGames`. The old "Other info" screen goes; its route stays for "Add from my notes".

### Phase 9: after the game
- **Create:** `/games/[id]/recap` (editable, then read-only once rated), the wrong-fact form, `app/admin/wrong-facts` (admin only: each report is emailed to Jed and listed there; clicking Fixed emails the announcer), CSV download, delete game, two optional final-score boxes.
- **Migration 0040:** `wrong_fact_reports`; the per-game recap tally (which boxes opened by voice and how often, when pinned storylines were up; owner only, deleted with the game); final score columns.
- **Reuse:** `game_feedback`, `lib/log/` (download, scrub, share). **Delete:** `FeedbackCard`.

### Phase 10: settings and launch check
- **Create:** `/settings/account`, `/calibrate`, `/seat`, `/boards`, `/partners`, `/privacy`; a password-change route; the sign-out-everywhere button (its route exists, no button calls it).
- **Launch check:** click-through of every route, Playwright for every flow, Lighthouse accessibility on public pages, the list of remaining `[PLACEHOLDER]`s, a redirect test for every old route, removal of the old tokens and `components/ui/`.

## Conflicts I found, and how each is settled

**The Nov 30 spec against the prompt (the prompt wins; these spec lines were fixed in Step 0, in their own commit)**
1. Spec section 11 still says the scrubbed log is on by default. The prompt says opt-in, off.
2. Spec sections 1 and 13 say print is not at launch. The prompt asks for "Print sheet" through the browser's print dialog.
3. Spec sections 9 and 13 put booth partners in phase 2. The prompt builds them now.
4. Spec section 3 ends onboarding with "set up your first real game (creates a draft)". The designs end at Done, then Home. No draft is created.
5. Spec still points at `docs/DESIGN.md`.

**The prompt against the repo**
6. `CLAUDE.md` says one screen per PR and "no UI before an approved mockup"; the prompt says one PR per phase from finished designs. `CLAUDE.md` gets updated.
7. `CLAUDE.md` says don't use `spotter-dev` without asking; the prompt asks for it. Treated as the OK; fallback above.
8. Account delete: the design only asks you to type DELETE; the server today also requires your password, or a Google sign-in in the last 10 minutes. I keep the server rule and add that step to the modal.

**The designs against the spec (the spec wins on what things do)**
9. Sports. The designs' pickers offer three sports and call volleyball and baseball "coming soon". The spec offers five. Five it is.
10. Seats. Onboarding has five announcer kinds (as the database does); Settings has three board seats. I keep the five and map them to the three.
11. Same name said again. Spec: nothing changes. Design: he moves to newest. The untouched engine already follows the spec; a tap moves him to newest.
12. An open box "never covers another open box" (spec). The designed overlay can. The newest sits on top.
13. Storyline headlines: the design draws them smaller than an open box's pronunciation (1.35em vs 1.75em). Jed: biggest text on the board is a product rule, so the spec wins. Headlines are at least as big as the pronunciation, with "+N more" when 8 don't fit.
14. Home checklist: spec has three items, the design six. The design wins.
15. Baseball stats: the design shows AVG, HR, RBI, ERA, K columns; today baseball stores free-text stat lines. I show the saved lines.
16. Schedule: the design drops neutral site and league game (in the spec and database) and adds a Note column that doesn't exist. I keep neutral and league and leave Note out.
17. Commitment is a roster field in the spec and appears in no design. Still open.
18. Coaching staff and team averages (PTS/G, RUSH/G) appear on the board and sheet; nothing stores them. Shown only where computable from uploads; otherwise left out.

**Inside the designs**
19. The sheet mode uses `SBBox`, which is on the "don't build" list. I build the sheet's box from it, since the sheet needs it.
20. The practice progress bar animates inside the board. Removed.
21. Key caps and the alert icon are about 15 px on the live board. Raised to 18. The calibration floor of 16 becomes 18.
22. Website Home says "Chrome, Edge or Safari" twice and "Chrome or Edge" twice, with two different "What do I need?" answers. Chrome or Edge until Safari is tested; one answer.
23. The recap times a storyline by game clock ("1ST Q 9:12"). There is no game clock. I show the time of day.
24. The rail's contents change with possession in the mockup; the handoff says pinned storylines grouped by team. I always show all pinned (up to 8).
25. "Check your email" says 30 minutes for every link. Right for resets; confirmation links last 24 hours. Each says its own.
26. Contact "sent" says a copy went to your email. Emailing any typed address invites abuse. Dropped and reworded.
27. Buttons that go nowhere in the mockups (Print sheet, Download game log, Copy link, draft Delete, Sign out everywhere) get real behavior.
28. Tab flips possession but is also how keyboard users move between controls. Tab flips only while the Board tab shows with no menu or dialog open.
29. Team detail shows "3 UPLOADS"; with no upload record kept, that count is left out.

**Promises and facts I can't verify**
30. "About 2½ hours a game for our founder" and the founder note stay `[PLACEHOLDER]` until Jed confirms them.
31. The website demo uses the browser's speech service (Chrome sends audio to Google). "Audio is never stored" is true of the real app; the demo keeps its "uses your browser's speech recognition" line by the mic button.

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
| 12 | Booth partners | Max 2, own accounts, codes end with the game, no O or I, 6 characters |
| 13 | Start before game day | Opens the mic check |
| 14 | Wrong-fact reports | Email to Jed + admin page; announcer emailed when fixed |
| 15 | Default calibration | 378 px for 10 cm, 3 ft |
| 16 | Basketball home side | **Right** |
| 17 | Final scores | **Asked for on the recap** |
| + | Server data | Recap tally yes; sign-up source yes; upload file names no |
| + | Top bar | End game button, plus a Game menu |
| + | Transcript | Thin footer line |
| + | Auto-flip | Three names in a row; the first two pop up top-right |
| + | Mic check | Three names, optional |
| + | Storyline size | Never smaller than an open box's pronunciation; "+N more" instead of shrinking |
| + | AI notes import | Kept, as "Add from my notes" in Storylines review |
| + | Scoring and regular lines | Both always shown in an open box |
| + | Live-board keys | X, Tab, and 2 and 3 stay; 1, S and P go |
| + | `foundation`'s extra commit | Carried into `testrun2` |
| + | Design files | Committed to `design/canvas/project/` |
| + | Phase 7 | Two PRs: 7a teams list and team page, 7b the upload |
| + | Upload file kinds | Guessed from the name, with a picker to change |
| + | "Add it as Mesa Verde" | Left out for now |
| + | Matcher safety checks on upload | Applied quietly; misread names are a fifth check |

## Verification (every phase)

1. Before starting: the four checks on a clean `testrun2`, results noted.
2. After: the four checks again, plus the phase's new Playwright specs.
3. By hand in the built app: each screen at 1440 x 900 (website also at 390), keyboard only, reduced motion on.
4. Phase 2 extra: a practice game called out loud; four names; X; Tab; mic unplugged.
5. Reviewer agent against the spec and handoff, then `/code-review`.
