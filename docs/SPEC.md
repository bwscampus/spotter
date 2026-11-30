# Product Spec: the next version (working name: Boothwise)

Status: draft for Jed's approval, Nov 29, 2026; updated Nov 30 with the decisions Jed made while approving the build plan (`docs/BUILD_PROGRESS.md`). Owner of every decision: Jed Sandler.
Where this spec doesn't answer a question, stop and ask Jed. Don't decide.
Final visual design comes from the approved designs in `design/canvas/project/*.dc.html`, with `docs/DESIGN_HANDOFF.md` describing how each screen behaves. Where a design file and the handoff disagree, the design file wins on looks and the handoff on behavior. Where either disagrees with this spec about what something does, this spec wins.

The product name isn't final (pending a USPTO check). Code uses one constant, `APP_NAME` in `lib/brand.ts`, so renaming is a one-line change. Until then the app keeps showing "StatCast".

---

## 1. What we're building

An announcer's spotting board that lives on screen. Before the game, the announcer uploads rosters and stats and gets a full board plus storylines. During the game, the whole board stays on screen. When the announcer says a player's name, that player's tile expands to show more. Storylines are the biggest text on the screen.

- **Users:** high school and small-college (NAIA, D-III, D-II at most) play-by-play, color and PA announcers, often working alone, on a 13 to 15 inch laptop about 2 to 3 feet away.
- **Launch:** mid-December 2026. The five sports offered are **football, basketball, ice hockey, volleyball and baseball** (code ids `football`, `basketball`, `ice_hockey`, `volleyball`, `baseball`). Football and basketball get the full new board, templates, stat lines and storylines first. Hockey, volleyball and baseball keep working at least as well as today, and get their own templates after launch. Every other sport (soccer, softball, water polo, lacrosse, other) is hidden. Its code may stay in the repo, but no screen offers it.
- **North-star metric:** announcers who call a second full game with it. Signups don't count.
- **Not at launch:** billing, the print PDF, learned layouts, web-researched storylines, live stats. See section 14 for phases. (The board's sheet view does print from the browser's print dialog at launch.)

## 2. One website (no installable app)

Decided Nov 30: this is a website, not an installable app. There's no "install" step, no install banner, no manifest prompts and no "Get the app" anywhere.

- **Public pages (no sign-in):** Home, How it works, Demo, Privacy, Terms, Contact, Sign in / Sign up. Calls to action read "Try it free" or "Start free", never "Get the app".
- **Signed-in pages:** Home, Teams, Games, Settings, and the live board. They all run in a normal browser tab.
- **Full screen replaces the app window.** The live board has a prominent Full Screen button (the browser Fullscreen API), which hides the tabs and address bar. It's offered in the mic check before every game, and the board keeps working if the announcer leaves full screen.
- **Supported browsers:** Chrome and Edge on a laptop. Safari only if Deepgram audio capture is confirmed to work there; otherwise Safari users see a "Use Chrome or Edge" screen.

## 3. Accounts and onboarding

- **Sign-in:** Google, or email and password. This is today's code, kept as is.
- **Onboarding:** keep it as short as possible, in this order:
  1. Two questions: which sports you call, and what kind of announcer you are (PA, TV play-by-play, TV color, radio play-by-play, radio color). Spell it "color". Football, basketball, ice hockey, volleyball and baseball can be picked. Other sports are listed as "coming soon" (with "Other" free text), and the answers are saved so we know what to build next.
  2. Pick a default board template (section 6). Uploading your own board comes in phase 2.
  3. Practice game (section 7).
  4. Done: a short summary, then Home. No draft is created here; the Home checklist leads to the first team and the first game.
- **Age:** accounts are for people 13 and older.
- After onboarding, Home shows a checklist until the first real game is called: Try it, Add both teams, Call your first game.

## 4. Teams and uploads

- A team is a school plus a sport, with its roster, season stats and schedule. Teams are private per announcer.
- **Uploads:** PDF, screenshot or photo, Excel or CSV, or pasted text, up to 10 files at a time and 20 MB each. AI reads the file into structured data. The file itself is never stored: it's parsed in memory and dropped.
- **Roster fields:** jersey number (keep "00" and "0" distinct), first name, last name, position, grade, height, starter flag (if known), pronunciation (only if a source gives it), commitment (only if a source gives it).
- **Basketball stat fields:** GP, PPG, RPG, APG, 3PM (season or per game), FT%, FG%, season high.
- **Football stat fields:**
  - passing: C-Att, yards, TD, INT, rating
  - rushing: carries, yards, TD, average, long, 100-yard games
  - receiving: catches, yards, TD, average, long
  - defense: tackles, TFL, sacks, INT, pass breakups, fumbles recovered and forced
  - kicking: PAT, FG with long, kickoffs and touchbacks
  - punting: punts, average, long, inside the 20
  - returns: KR and PR count, yards and long
  - linemen: pancakes, if listed
- **For every stat field:** if it's missing from the source, leave it blank. Never estimate.
- **Schedule:** date, opponent, score, home/away/neutral, league game yes/no.
- **Pronunciations:**
  - Respelling style: hyphenated syllables with the stressed syllable in caps ("mar-TEE-nez").
  - Never invent a pronunciation. Show one only if it came from an upload or the announcer typed it.
  - In prep, every player without a pronunciation gets a one-tap "Add pronunciation" field. The announcer types it once, and it's saved for that player across all future games.
  - Open decision: whether AI may suggest pronunciations for the announcer to confirm. Not at launch.
- **Validation shown to the announcer:** names that appear in stats but not on the roster, duplicate jersey numbers, and players with no stats.
- Editing a roster during a live game updates the live board right away. This is today's behavior; keep it.

## 5. Games

- A game is two teams, a date and time, a site, and a sport. Games can be saved as **drafts** before they start.
- Starting a game opens the live screen.
- Ending a game opens the post-game screen.
- Drafts older than 14 days past their date are cleaned up, as today.

## 6. Board templates

A board template decides how players are grouped, ordered and shown, both on screen and later on paper. Each announcer picks one per sport. In phase 2 they can also upload their own board and have it learned (section 13).

### Default templates (research done; mockups come before they're built)

**Basketball**
- **B1, Number lookup (the default):** both teams side by side, every player in strict jersey order ("00" before "0"), starters marked with a filled number block instead of being moved to the top. This is the standard for basketball, because any of about 15 players can check in at any dead ball, so the board works as a number lookup.
- **B2, Starters first:** the five starters as larger tiles at the top of each team, the bench in jersey order below.
- **B3, Compact grid:** equal tiles in a grid, jersey order. Built for 13-inch screens and big rosters.

**Football**
- **F1, Position boxes (the default):** one box per position group, linemen at the top, starters first and then backups, each group in jersey order. Offense of the team with the ball on top, the other team's defense below. This is Jed's own board.
  - Without a depth chart, starters are the statistical leaders at each position.
  - Starters get full tiles; backups sit in a compact row under them.
  - A position with no stats at all (often the offensive line) shows its rostered players in jersey order.
- **F2, Formation:** offense drawn in formation positions (QB, backs, receivers, line) and defense in its alignment, the classic network style.
- **F3, Number order:** every player in jersey number order, with position shown on the tile. Popular with PA announcers.

Each template defines: grouping, order within groups, which fields show at rest, which fields show when expanded, and the print layout (phase 2).

## 7. The live screen

### Rules that never bend (from tested research and past games)
- **No animation.** Tiles appear and expand instantly. Nothing slides or fades. (Animation is welcome on the website and on prep screens, but never here.)
- **Nothing changes size once shown.** An expanded tile keeps its size while its numbers update in place.
- **Everything scales from one base font size**, set from a calibration screen (stretch a box to 100 mm against a ruler) and the announcer's seat distance.
- **The live path stays synchronous.** Mic, then Deepgram, then the matcher in the browser, then the board. Nothing on that path may `await`, fetch or touch storage. Everything the game needs is loaded before the mic turns on.
- **No clicks needed during play.** Listening starts and stops with one button. The keys are **X** (collapse the newest expanded tile when the match was wrong), **2** and **3** (collapse the second-newest and the oldest expanded tile the same way, kept from today's screen), and, for football, **Tab** (flip which team's offense is on top). Today's other keys are gone (decided Nov 30): 1 did the same as X, S swapped scoring and regular stats, and P opened the team panel.
- **The computer must not sleep.** Keep today's screen wake lock.

### Layout (13 to 15 inch laptop, landscape)
- **Top bar (slim):** listening status, game title ("Away at Home"), tabs (Board, Roster, Schedule, Notes), the possession flip (football), Start/Stop listening, and a prominent Full Screen button. Also an End game button (it asks first, then opens the post-game screen) and one Game menu holding the mic picker, booth controls and Refresh rosters.
- **Footer:** one thin line showing the last words heard.
- **Storyline column (left, about 22% of the width):** pinned storylines, the largest text on the screen. This is a product rule, not a look: a headline is never smaller than the pronunciation on an expanded tile. Up to 8 can be pinned. If they don't all fit at that size, the column shows as many as fit and a "+N more" line. Headlines are never shrunk to fit.
- **The board (the rest):**
  - **Basketball:** both teams side by side. Home on the right by default; a setting swaps it to match where the benches sit from the announcer's seat.
  - **Football:** offense of the team with the ball on top, the other team's defense below. The board flips automatically after three names in a row that aren't on either unit showing. The first two of those open as pop-ups stacked in the board's top-right corner, never over the storyline column. Tab flips it manually.

### Tiles at rest
- **Pronunciation is the biggest text on the tile.** If there's no pronunciation, the LAST name in caps takes that spot.
- Under it: first and last name.
- Beside it: jersey number in the team's color band. Starters get a filled number block; everyone else gets an outlined one.
- No stats at rest.

### When a name is said
- The matcher fires (today's matching engine, unchanged) and that tile **expands in place to about 3x its size**, growing toward the center of the screen. It never covers another expanded tile or the storyline column.
- The expanded tile shows, in this order:
  1. pronunciation (biggest)
  2. first and last name
  3. position · grade · height
  4. stat line 1 (basketball: PPG · RPG · APG)
  5. stat line 2 (basketball: 3PM · FT% · season high)
  6. a storyline tag, if this player has a pinned storyline
- **Football stat lines depend on the player's role.** Up to 3 lines, written the way they're said. Zero values are left out ("0 TD" never shows).

  | Role | Line 1 | Line 2 | Line 3 |
  | --- | --- | --- | --- |
  | QB | C-Att, yds | TD · INT · rating | Rush: car-yds, TD |
  | RB | car, yds, TD | avg · long · 100-yd games | Rec: rec-yds |
  | WR / TE | rec, yds, TD | avg · long | KR or PR if he returns |
  | Defense | tackles · TFL | sacks, INT, PBU, FR, FF (those he has) | |
  | OL | pancakes (if listed) | | |
  | K | PAT x/y · FG x/y (long) | KO · touchbacks | |
  | P | punts, avg | long · inside 20 | |
  | Returner | KR n-yds (avg) | PR n-yds (avg) | KR long / PR long |
- Up to **3 tiles expanded** at once. The newest has the accent outline and is highlighted so it's easy to find. A 4th name collapses the oldest.
- The named player's storyline is **highlighted in the storyline column**. Nothing new pops up.
- Saying the same name again while the tile is already expanded doesn't change anything.
- Players who share a surname: today's matcher behavior (show both) carries over.
- Existing triggers carry over: scoring words before a name ("bucket," "three," "touchdown," "goal") lead that tile's stat lines with scoring stats. An expanded tile always shows both its scoring and its regular lines; the scoring word only changes which comes first.
- **"Already said" tracker:** when the transcript shows the announcer has said a stat line or storyline, it dims. Phase 2.

### Practice mode
- The same live screen with two sample teams of made-up players and a short list of names to read aloud. It's used in onboarding, and it's what the demo video records.

## 8. Storylines

### At launch: facts computed in code only (no AI, no web)
These are computed from the uploads, so they can't be made up:
- **Milestones within reach:** a player near a round number, such as 57 yards from 1,000 on the season (football) or 12 points from 1,000 career points (basketball). Career milestones only if career totals were uploaded.
- **Team leaders:** the scoring, rushing, passing, tackles and sacks leaders (football), or the scoring, rebounding and assists leaders (basketball), with their numbers.
- **Streaks:** a team's win or loss streak, from its schedule.
- **Recent form:** last 3 games' points per game against the season average, for a team or for its top scorer.
- **Series and common opponents:** an earlier meeting this season, and results against shared opponents, from the two schedules.
- **Season highs.**

### Each storyline has
A headline of 8 words or fewer, one support line, a type tag, the player or team it's about, and its source (which upload it came from). Ranked by how sayable and how fresh it is. The top 5 are pinned by default.

### In prep
The announcer can pin, hide, edit, add or reorder storylines.

**Add from my notes** (kept from today's "Other info" import): the announcer pastes their own notes, AI suggests storylines from them, each tagged "Your note", and the announcer approves them one by one. Nothing from it reaches the board unapproved, and it runs under the same no-retention AI rules as uploads.

### Phase 2: web research
Claude Sonnet 5.5 with web search runs about 10 to 15 searches per game, across local news, school sites and league pages. Every fact must keep its URL: no source, no storyline. Facts are summarized in its own words, never copied. Nothing speculative about minors: injuries appear only as already-reported "returns from" facts.

## 9. Prep screens (dashboard)

- **Home:** next games, drafts and the checklist.
- **Teams:** a list and a detail view with roster, stats, schedule and pronunciations, all editable.
- **Game setup:** pick two teams (or upload new ones), pick a board template, and review storylines.
- **Past games:** names spotted, storylines used, and a download of the game log.
- **Settings:** account, base font calibration, seat, home/away side, default templates per sport, booth partners, privacy.
- **Visual direction:** final designs come from approved mockups. The working direction from Oct 5: dense and functional rather than decorative, tables over cards, a light theme, one accent color, the same header on every screen, and page actions in a toolbar under it. It must look designed by a professional, not generated.

## 10. Post-game

A recap (who was named most, which storylines were used), a one-tap rating, a "wrong fact" button per storyline, two optional final-score boxes, and a feedback box. A wrong-fact report is emailed to Jed and listed on an admin-only page; marking it fixed there emails the announcer. The recap's per-game tally (which tiles opened by voice and how often, and when pinned storylines were up) is saved with the game, for its owner only, and deleted with it. After an announcer's first game, Jed emails them personally. That isn't automated.

## 11. Privacy and safety rules (kept from today)

- Uploaded files are never stored. Audio is never stored or sent anywhere except Deepgram's live stream.
- Analytics carry codes and counts only: never player names, jersey numbers, heard words, transcripts or file contents.
- The browser game log stays in the browser except through the user's own download, and the scrubbed shared copy, which is opt-in and off by default (decided Nov 30; it was on by default before).
- Upload file names are not stored. A source reads as its kind, team and date ("from Harbor Prep stats, Nov 29").
- AI calls go only to providers that keep nothing and don't train on prompts (today's OpenRouter settings: `zdr: true`, `data_collection: "deny"`). Rosters name minors.
- Keys stay on the server. The browser gets only a short-lived Deepgram token.
- Identity always comes from the session. Every query is scoped to its owner.

## 12. Technical rules

- Same stack: Next.js 16, Railway, Postgres with raw `pg` and numbered SQL migrations, vitest, plus Playwright for end-to-end tests.
- **Branches:**
  - The repo has exactly three branches: `main`, `v1` and `testrun2`, plus short-lived work branches that are deleted once merged.
  - `v1` is a frozen copy of the old `main`. Never change it.
  - `testrun2` is where this version is built. Work happens on short branches off `testrun2`, with a pull request into `testrun2`.
  - At launch, `testrun2` merges into `main`.
- **Kept from the old code** (tests included): `lib/matching`, `lib/deepgram`, `lib/audio` (never edit `matcher.ts` scoring or thresholds), sign-in and sessions, the owner-scoped database pattern, roster and stat extraction.
- **Removed:** the live-stats engine and its tools, and every old screen as its replacement lands.
- **Database:**
  - New migrations number on after the existing ones. Never edit an old migration.
  - Keep `users` and `sessions` so accounts carry over.
  - Don't drop old tables until a week after launch, so `v1` can still run if it has to.
- **Testing the live screen:** Playwright launches Chrome with a fake microphone that plays recorded practice calls (`--use-fake-device-for-media-stream --use-fake-ui-for-media-stream --use-file-for-fake-audio-capture=<file>.wav%noloop`), then checks which tiles expanded and which storylines lit up. Audio fixtures use made-up names only.

## 13. Phase 2 and later (specified now, not built for launch)

- **Learned layouts ("Dynamic UI"):**
  - The announcer uploads their own board (PDF, Excel or photo). Claude Sonnet 5.5 vision turns it into a template: grouping, order, fields per box and color rules. It records the structure, not the pixels.
  - The announcer gets a preview with this week's data and an editor.
  - Once saved, it's used for every future game. AI runs once per template, not once per game.
- **Print:** a PDF in the chosen template, 8.5 x 11 or 11 x 17, both teams, with pinned storylines. Printed from the browser's print dialog.
- **Web-researched storylines** (section 8).
- **Billing (phase 3):**
  - Free trial of 2 full games, no card.
  - Board only: $3 per game. Game Pass: $5 per game, or 10 for $39.
  - Pro: $24 a month or $179 a year, with 12 live games a month, then $2 each. Founding Pro: $12 a month for the first 25 subscribers.
  - Booth partner seats are free.
  - Stripe Checkout and webhooks.
- **Templates, stat lines and storylines for hockey, volleyball and baseball:** right after launch. The other hidden sports follow in the order onboarding answers ask for them.
- **Live stats:** only from an official feed (StatBroadcast) for college games, never from the announcer's voice.

## 14. Build order to the mid-December launch (pull requests into `testrun2`)

Superseded Nov 30 by the 10 phases in `docs/BUILD_PROGRESS.md`, one pull request per phase. Booth partners are built at launch (max 2 per game, own accounts, 6-character codes that end with the game). The earlier order is kept below for the record.

1. **Foundation:** archive branches, strip the live-stats engine, new short `CLAUDE.md`, `.claude` setup (hooks, reviewer agent), Playwright fake-mic harness, the `APP_NAME` constant. No visible change.
2. **Website and onboarding:** new public pages, sign-in, onboarding. Mockups first.
3. **Teams and game setup:** uploads, rosters, pronunciations, drafts, template picker (B1 to B3 and F1 to F3). Mockups first.
4. **Live board:** football and basketball boards, tiles, expansion, the football possession flip, storyline column, top bar, practice mode. Mockups first.
5. **Storylines (code-computed) and post-game.** Mockups first.
6. **End-to-end tests, a real game called on the `testrun2` site, fixes, launch.**

Every pull request is done only when `npm run check`, `npm run build`, `npm run test:db` and the Playwright tests pass, the reviewer agent finds no gaps against this spec, and screenshots of every changed screen are attached.

## 15. Open decisions (ask Jed; don't guess)

1. The final name and domain.
2. Whether AI may suggest pronunciations for the announcer to confirm.
3. Whether the storyline-research model can run under the no-retention routing (check before building phase 2).
4. Settled Nov 30: the approved designs are in `design/canvas/project/` with `docs/DESIGN_HANDOFF.md`.
5. Decided Nov 29: five sports are offered (football, basketball, ice hockey, volleyball, baseball). Football and basketball get the new board first.
