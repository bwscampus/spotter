# StatCast: design handoff (Parts 1 to 6)

Saved Nov 30, 2026 from Jed's DESIGN_HANDOFF.txt, word for word. The design files it describes are in `design/canvas/project/`. Where a design file and this handoff disagree, the design file wins on looks and this handoff wins on behavior. Where either disagrees with `docs/SPEC.md` on what something does, the spec wins. Decisions Jed made after this was written are in `docs/BUILD_PROGRESS.md`.

Canvas: "Full product design" · https://claude.ai/artifact/V2ztrs8rZVaA9YoG68gSiN

Decision baked in: StatCast is a website used in a normal Chrome or Edge tab on a laptop. There is no installable app.

Visual system "Scorebook": paper #F3EFE6, ink #1A1917, stamp red #B3261E (primary buttons), white boards, highlighter #FFE97A. Team colors only in big blocks: Valley Ridge #1B2A4A, Harbor Prep #6E1A2B, Mesa Verde #1F5B3A. Fonts: IBM Plex Sans (body), Plex Sans Condensed (headings, bands), Plex Mono (labels, numbers), Atkinson Hyperlegible Next (all board text). Square corners, hard offset shadows (6px 6px 0 ink), 2px ink borders, black section bands. Signed-in pages are 1440 x 900: AppHeader (60px), then a toolbar (64px, #FBF8F1, 2px ink bottom border) with page title and page actions, then content.

Every artboard file name maps 1:1 to something to build. "X.dc.html" files that take props are the components; files with a suffix (T-List-Empty) are the same component with props set.

## 1. FILE MAP

file → page → what it is → suggested route → states shown

### SHARED COMPONENTS (page "Shared board")

- GameBoard → Shared board → the live and sheet board for every sport, template and state → component (used at /games/[id]/live, /demo, /games/[id]/preview, /setup/try) → live / sheet; football, basketball, hockey; F1 F2 F3 B1 B2 B3; listening / idle / reconnecting; storylines on / off; practice off / on / done; tabs board / roster / schedule / notes; 9 alerts; toast
- LBox → Shared board → one live player box (rest + open overlay) → component → rest, open, newest, chip, 4 overlay directions, same-surname, close button
- AppHeader → Shared board → signed-in header → component → active: home / teams / games / settings / none; with or without "New game"
- SiteHeader → Shared board → public website header → component → active: home / how / demo / faq / signin / none
- SiteFooter → Shared board → public website footer → component → one state
- O-Flow → Shared board → onboarding flow (one component, all steps) → /setup → about / template / try / done
- T-Upload → Shared board → upload flow (full page or side panel) → /teams/new and inside /games/new → drop / reading / review / saved; 4 errors; embed
- W-Legal → Shared board → long-text legal template → /privacy, /terms → doc: privacy / terms
- (Old, do not build: Board, Tile, FullBoard, SBBox, and the Press Box, Scorebook, Instrument pages.)

### PART 1 · BOARD SYSTEM (page "Board system")

- BS-Live-VR → Board system → live board, Valley Ridge on offense → /games/[id]/live → listening, 1 open
- BS-Live-Flip → Board system → after Flip possession → /games/[id]/live → Harbor Prep on offense
- BS-State-Idle → Board system → not listening yet → /games/[id]/live → idle
- BS-State-Listening → Board system → 3 boxes open, newest highlighted → /games/[id]/live → listening, 3 open
- BS-State-Reconnect → Board system → speech reconnecting banner → /games/[id]/live → reconnecting
- BS-State-SameName → Board system → two players with one surname open → /games/[id]/live → first names shown
- BS-State-XKey → Board system → X closed a wrong match → /games/[id]/live → toast
- BS-State-NoStories → Board system → no storylines → /games/[id]/live → empty rail
- BS-Practice → Board system → practice mode, 1 of 3 → /setup/try → practice on
- BS-PracticeDone → Board system → practice complete → /setup/try → practice done
- BS-MicCheck → Board system → mic check before going live → /games/[id]/mic-check → waiting / heard / missed
- BS-T-F1, BS-T-F2, BS-T-F3 → Board system → football templates → /games/[id]/live → F1, F2, F3
- BS-T-B1, BS-T-B2, BS-T-B3 → Board system → basketball templates → /games/[id]/live → B1, B2, B3
- BS-Hockey → Board system → hockey number lookup → /games/[id]/live → hockey
- BS-Sheet-Off, BS-Sheet-Def, BS-Sheet-BB → Board system → printable sheets → /games/[id]/preview?mode=sheet → offense, defense, basketball

### PART 2 · WEBSITE (page "Website"; fluid, shown at 1440 and 390)

- W-Home → Website → landing page → / → auto-cycling live demo, mic on
- W-How → Website → how it works, 5 steps → /how-it-works → one state
- W-Demo → Website → full-page interactive board → /demo → mic off / on
- W-Contact → Website → contact form → /contact → empty
- W-Contact-Error → Website → contact, missing email → /contact → error
- W-Contact-Sent → Website → contact, sent → /contact → sent
- W-404 → Website → not found → (catch-all) → one state
- W-Auth → Website → sign in → /sign-in → default
- W-Auth-Wrong → Website → sign in, wrong password → /sign-in → error
- W-Auth-TooMany → Website → sign in, locked out → /sign-in → error, locked
- W-SignUp → Website → sign up → /sign-up → default
- W-SignUp-Exists → Website → sign up, account exists → /sign-up → error
- W-Forgot → Website → forgot password → /forgot-password → default
- W-Check → Website → check your email → /check-email → default, resent
- W-Reset → Website → new password → /reset-password?token= → default
- W-Reset-Expired → Website → reset link expired → /forgot-password?expired=1 → error
- W-Privacy → Website → privacy policy → /privacy → one state
- W-Terms → Website → terms → /terms → one state
- P-Home, P-How, P-Demo, P-SignIn, P-SignUp, P-Auth-Wrong, P-Forgot, P-Check, P-Reset, P-Privacy, P-Contact, P-404 → Website → the same pages at 390 wide → same routes → phone layout

### PART 3 · ONBOARDING AND HOME (pages "Onboarding", "Signed-in home")

- O-Prototype → Onboarding → click-through of the whole setup → /setup → all steps
- O-About → Onboarding → step 1, about you → /setup/about → default
- O-About-Error → Onboarding → step 1, no sport picked → /setup/about → error
- O-Template → Onboarding → step 2, football templates → /setup/template → football tab
- O-Template-BB → Onboarding → step 2, basketball templates → /setup/template → basketball tab
- O-Try → Onboarding → step 3, practice board → /setup/try → practice on
- O-Done → Onboarding → setup done → /setup/done → summary
- A-Home-New → Signed-in home → home for a new user → /home → checklist
- A-Home → Signed-in home → home for a returning user → /home → next game, tables

### PART 4 · TEAMS AND GAMES (page "Site: teams and games")

- T-List → teams list → /teams → list
- T-List-Empty → teams list → /teams → empty
- T-List-Loading → teams list → /teams → loading skeleton
- T-List-NoMatch → teams list → /teams?q= → no search results
- T-Upload-Drop → upload step 1 → /teams/new (or /teams/[id]/upload) → files queued
- T-Upload-Reading → upload step 2 → same → reading progress
- T-Upload-Review → upload step 3 → same → roster table + 4 flags
- T-Upload-Saved → upload step 4 → same → saved
- T-Upload-Err-Unreadable / -Err-Empty / -Err-TooBig → upload errors → same → drop step with error
- T-Upload-Err-WrongTeam → upload error → same → review step with blocking alert
- T-Detail → team detail, Roster tab → /teams/[id] → editable roster
- T-Detail-Stats → Stats tab, football → /teams/[id]?tab=stats → 6 categories
- T-Detail-Stats-BB / -HK / -VB / -BSB → Stats tab per sport → /teams/[id]?tab=stats → basketball, hockey, volleyball, baseball
- T-Detail-Schedule → Schedule tab → /teams/[id]?tab=schedule → results
- T-Detail-Games → Games tab → /teams/[id]?tab=games → games list
- T-Detail-Delete → delete team confirm → /teams/[id] → modal open
- G-New → new game → /games/new → valid
- G-New-Missing → new game → /games/new → missing home team
- G-New-Same → new game → /games/new → same team twice
- G-New-Panel → new game with upload side panel → /games/new → panel open
- G-Storylines → storylines review → /games/[id]/storylines → normal
- G-Storylines-Edit → storylines review → same → one storyline in edit
- G-Storylines-Empty → storylines review → same → not enough data
- G-Preview → board preview → /games/[id]/preview → live
- G-Preview-Sheet → board preview → /games/[id]/preview?mode=sheet → sheet
- G-List → games, Upcoming → /games → upcoming
- G-List-Drafts → games, Drafts → /games?tab=drafts → drafts
- G-List-Past → games, Past → /games?tab=past → past
- G-List-Empty → games → /games → all tabs empty
- G-Join → join a booth → /games/join → enter code
- G-Join-Found / -Wrong / -Ended / -Full → join states → /games/join/[code] → found, wrong code, ended, full
- G-Join-Guest → partner's live board → /games/[id]/live → "Joined Jed's game" alert

### PART 5 · AFTER THE GAME (page "Site: after the game")

- R-Recap → recap → /games/[id]/recap → editable
- R-Recap-WrongFact → recap → same → wrong fact form open
- R-Past → past game → /games/[id]/recap (after rated) → read-only
- R-Past-Delete → past game → same → delete confirm

### PART 6 · SETTINGS AND SYSTEM (page "Settings and system")

- S-Settings → settings, Account → /settings/account → default
- S-Settings-Calibrate → /settings/calibrate → default (378 px, 3 ft)
- S-Settings-Seat → /settings/seat → play-by-play picked
- S-Settings-Boards → /settings/boards → home on left
- S-Settings-Partners → /settings/partners → 2 partners
- S-Settings-Privacy → /settings/privacy → sharing off
- S-Settings-Delete → /settings/account → delete modal, wrong text typed
- X-Alerts-Quiet / -Disconnected / -Reconnecting / -Sleep / -PartnerIn / -PartnerOut / -Roster / -NotListening / -FullScreen → live board alerts → /games/[id]/live → one alert each
- X-System → toasts → (component library) → success, error, info, undo, board toast
- X-System-Modal → confirm modal → library → destructive, neutral
- X-System-Empty → empty states → library → teams, upcoming, drafts, past
- X-System-Skeleton → loading → library → table, board
- X-System-Offline → offline → library → page banner, board banner
- X-System-Fields → field states → library → default, filled, hint, 3 error kinds, disabled, error summary
- X-Browser → Use Chrome or Edge → /use-chrome (redirect from any page that needs the mic) → one state

## 2. SCREENS (Parts 4 to 6, plus changed Part 1 to 3 screens)

### T-List · Teams list

Purpose: see every team (one school in one sport) and get to it.

Fields: Search (text, filters by school name as you type, no validation). Sport filter (select: All sports, Football, Basketball, Ice hockey).

Buttons: "Add team" → /teams/new. Row school name or "Open" → /teams/[id]. "Update" → /teams/[id]/upload.

Table columns: Team (color square + name) · Sport · Players · Last updated · Used in (n games / "Not used yet") · Needs a look (tag: "OK" green, or "2 pronunciations", "No stats yet", "1 unmatched name" amber).

Helper line: "A team is one school in one sport. Valley Ridge football and Valley Ridge basketball are two teams."

Empty: "No teams yet" / "Upload a roster to add your first team. A PDF, a phone photo, a spreadsheet or pasted text all work." / button "Add team" / "Files are read, then deleted. We never store them."

No results: "No teams match "[query]"" / "Check the spelling, or add it as a new team." / "Clear search", "Add team".

Loading: table header plus 6 grey skeleton rows, shown after 300 ms.

Data: team.id, school, sport, color, playerCount, updatedAt, gamesCount, flags {missingPronunciations, noStats, unmatchedNames}.

### T-Upload · Add or update a team (4 steps; also embedded as a side panel in G-New)

Toolbar: breadcrumb "Teams / Add a team", title, step indicator Drop → Reading → Review → Saved (done = ink box with ✓, current = highlighter).

**Step 1 Drop:**

- Fields: School (text, required: "Add the school's name."). Sport (select). File drop zone (label wraps a hidden multi-file input; accepts .pdf .jpg .jpeg .png .heic .xlsx .xls .csv .txt; max 20 MB each, 10 files). "Or paste a table" textarea (optional).
- Drop zone copy: "Drop a roster, stats or schedule: PDF, photo, spreadsheet or pasted text." / "Several files at once is fine. Choose files" / "PDF · JPG · PNG · HEIC · XLSX · CSV · UP TO 20 MB EACH · 10 FILES MAX". Under it: "Files are read, then deleted. We never store them."
- Queued files table: type tag, name, size, "Remove".
- Buttons: "Read 3 files" (count updates) → step 2 (blocked with the School error if empty). "Cancel" → /teams (or closes the panel).
- Side column (full page only): "WHAT WE PULL OUT" (Roster: number, name, position, grade, height, weight · Stats: season totals for each player · Schedule: dates, opponents, results); "PHOTOS READ BEST WHEN" (the page is flat and fills the frame · the light is even, no glare · one page per photo); "Pronunciations aren't in most rosters. You'll add them on the next screen, once, and they're saved for every game."
- Errors (red alert above the file list, with an action button):
  - Unreadable: "We couldn't read HP_schedule.jpg." / "The photo is too blurry to make out the text. Retake it flat in even light, or upload the PDF if the school has one." / [Replace file]
  - Empty: "HP_stats.xlsx has nothing in it." / "The file opened, but there are no rows. Check that you exported the right sheet." / [Replace file]
  - Too big: "HP_film_notes.pdf is 46 MB." / "The limit is 20 MB per file. Upload just the roster and stats pages, or compress the PDF." / [Remove file]

**Step 2 Reading:** card "READING 3 FILES · ABOUT 20 SECONDS", 3 phases with DONE / WORKING / NEXT: Reading file ("3 of 3 files opened"), Finding players ("48 players found on HP_roster_2026.pdf"), Matching stats ("Lining up stat rows with roster names"). Progress bar (role=progressbar). Footer: "Files are read, then deleted. We never store them." + "Cancel" → step 1.

**Step 3 Review:**

- Header: "Harbor Prep · Football · 16 of 48 players shown" + "Click any cell to edit." + filter: All / Needs a look / No pronunciation.
- Table columns: # (editable; "0" and "00" stay different strings), First, Last, Pronunciation (editable, red text, placeholder "Add pronunciation"), Pos, Grade, Ht, Starter (checkbox). Flagged rows amber (#FFF4DB); missing pronunciation rows pale yellow.
- Hint: "Pronunciation: write it how it sounds, stressed syllable in caps, like kass-teh-YAH-no."
- Flags panel ("4 THINGS TO CHECK" → "ALL CHECKED"), each with tag, headline, detail, "Fix" → options; picking one shows "✓ [result]":
  - NOT ON ROSTER: "D. Ferreira is in the stats but not on the roster." / "14 tackles, 2 sacks in HP_stats.xlsx." / Match to #44 Diego Ferreira (added late) · Add as a new player · Leave him out
  - SAME NUMBER: "Two players wear #21: Marcus Lee and Andre Lee." / "If one changed numbers, fix it in the table. Some schools do repeat numbers across offense and defense." / Keep both on #21 · I'll fix the number in the table
  - NO STATS: "3 players have no stats: #55 Brandt, #64 Ibarra, #72 Kowalczyk." / "Normal for linemen. Their boxes will show position, grade and size only." / That's fine, keep them
  - TEAM NAME: "HP_stats.xlsx says "Harbor Prep JV"." / "This roster is varsity. Using JV stats would put the wrong numbers on your board." / It's varsity, use it · Remove that file's stats
  - Footer of panel: ""0" and "00" are kept as different numbers."
- Different team detected (blocking alert at top of Review): "HP_stats.xlsx looks like Mesa Verde, not Harbor Prep." / "Its header says Mesa Verde Football, and 31 of its 33 names aren't on this roster. Nothing from it is in the table yet." / [Remove that file] [Add it as Mesa Verde] [It's Harbor Prep, use it]
- Bottom bar: "Save team (N unchecked)" / "Save team" → step 4 (saving with unchecked flags is allowed). "Back to files". "The original files are already deleted. Only this table is saved."

**Step 4 Saved:** team color band, "Team saved.", 4 counts (Players, With stats, Pronunciations, Games on schedule), "2 players still need a pronunciation. You can add them any time from the team page. The 3 files you uploaded are deleted." Buttons: "Add the other team" → step 1 for a new team; "Back to game" → /games/new (keeps the draft); "View team" → /teams/[id].

Data: parsed players {number(string), first, last, pronunciation, position, grade, height, weight, starter}, stats rows by player, schedule rows, detected team name, per-file results, flags[].

### T-Detail · Team detail

Header: team color block with breadcrumb "Teams / [Sport]" and school name; tabs ROSTER / STATS / SCHEDULE / GAMES; meta "48 PLAYERS · UPDATED NOV 29 · 3 UPLOADS"; "Upload new files" → /teams/[id]/upload; "Delete team" (outline red) → confirm modal.

Roster: filter All / Missing pronunciation (n) / Starters; hint "Write it how it sounds: kass-teh-YAH-no (stressed syllable in caps)"; "Changes save as you type." Columns #, First, Last, Pronunciation (inline input, placeholder "Add pronunciation", amber border when empty), Pos, Grade, Ht, Wt, Starter. Validation: pronunciation free text, trim, max 60 chars.

Stats: football has category tabs Passing (CMP ATT PCT YDS TD INT LNG), Rushing (CAR YDS AVG TD LNG), Receiving (REC YDS AVG TD LNG), Defense (TKL TFL SACK INT PBU FF), Kicking (FGM FGA LNG XPM XPA PTS), Returns (KR, KR YDS, PR, PR YDS, TD). Basketball: PPG RPG APG 3PM FT% FG% HIGH. Hockey: G A PTS +/- SV%. Volleyball: K A D B ACE. Baseball: AVG HR RBI ERA K. Numbers right-aligned mono. Source line e.g. "Season totals from HP_stats.xlsx, uploaded Nov 29". Footer: "Blank means the upload didn't have it. We never fill in a number."

Schedule: Date, Opponent, Where, Result tag (W green / L red / NEXT grey), Score, Note. Source + record line.

Games: Date, Game, Status tag, Template, Open / Recap link. "Games you set up in StatCast that use this team."

Delete modal: "Delete Harbor Prep football?" / "This removes 48 players, their pronunciations, stats and schedule. You can't undo it." / "It's used in 2 games. Past recaps keep their names. The upcoming game will need a new team." / [Cancel] [Delete team] → /teams.

Data: team, players, stats by category, schedule, games referencing the team.

### G-New · New game

Toolbar: "Games / New", step pills 1 GAME · 2 STORYLINES · 3 PREVIEW, "✓ Draft saved [time]" after saving, "Save as draft", "Continue to storylines".

Rows (label column 200px, ruled):

1. Sport: radio segment Football / Basketball / Ice hockey (changing sport resets template to that sport's default).
2. Teams: Away select, swap button (aria "Swap home and away"), Home select; each has "+ Upload a new team" → opens T-Upload in a 640px right side panel over a scrim (embed mode, close × in panel header). Validation on Continue: "Pick an away team." / "Pick a home team." / "Away and home can't be the same team." Error summary at top: "Fix this to continue: [messages]" linking to the field.
3. When and where: Date (date, required to finish, allowed in draft), Kickoff (time), Site (optional text, placeholder "Stadium or gym").
4. Board: 3 radio cards with a mini thumbnail; first is tagged DEFAULT; subtitle "From Settings: F1 Position boxes. Change it just for this game."
5. Booth partner (optional): "Up to 2. Their mic opens boxes on your board too." Saved partners as toggle chips (Dana Ortiz color, Marcus Reyes stats); "Create invite code" shows code box "7KQ-4MD" + "Copy link" + "Works until this game ends."; at 2: "2 partners max. Remove one to add another."

Summary aside "THE GAME": away and home blocks in team colors, checklist (Teams BOTH SAVED / MISSING, When, Board, Pronunciations "2 MISSING (HP)", Booth partner), "Next: we build storylines from both teams' uploads. You review them before the game."

Buttons: Save as draft → saves with any missing fields, shows status. Continue → validates teams; when valid goes to /games/[id]/storylines.

Data: teams by sport, settings.defaultTemplate[sport], savedPartners, game draft {sport, awayTeamId, homeTeamId, date, time, site, template, partners[], inviteCode}.

### G-Storylines · Storylines review

Toolbar: breadcrumb with game, pills (✓ GAME links back), "← Back", "Continue to preview".

Note bar: "Built from your uploads. Facts can't be made up, but check them." + "N PINNED · ON THE BOARD".

List grouped VALLEY RIDGE / HARBOR PREP / THE GAME (sticky colored group headers with counts). Each row: move up / move down buttons (keyboard-accessible reorder; build drag-and-drop on the same handle), rank number, pin toggle (aria-pressed), headline (8 words max), detail line, type tag (MILESTONE, LEADER, STREAK, RECENT FORM, SERIES, SEASON HIGH, YOUR NOTE), source tag ("from Valley Ridge stats, uploaded Nov 28"), Edit, Hide. Pinned rows: highlighter edge and pale yellow background. Default: top 5 pinned.

Edit inline: headline input + live "N OF 8 WORDS" (red over 8, Save refuses), detail input, Save / Cancel.

Hidden: collapsible "HIDDEN (n) · NOT ON THE BOARD" with "Show again".

Add your own: Headline (required, max 8 words: "· ADD A HEADLINE" / "· TOO LONG FOR THE BOARD"), Detail (optional), About (Valley Ridge / Harbor Prep / The game), Type. "Add storyline" adds it pinned, tagged "Your note". "Yours are tagged "Your note" so you know they didn't come from a file."

"ON THE BOARD" preview list: pinned headlines in order. "Pinned storylines show in the board's side rail, grouped by team. Up to 8 fit."

Empty: "NO STORYLINES YET" / "Not enough in your uploads to write storylines." / "Both teams have rosters, but no season stats or schedule. Storylines come from numbers: leaders, streaks, milestones and results. We don't guess." / table of what each team has / [Upload stats] [Write your own] [Continue without storylines].

Data: storyline {id, teamId|game, headline, detail, type, source {kind, team, uploadedAt} | "Your note", pinned, hidden, order}.

### G-Preview · Board preview

Toolbar: pills (✓ GAME, ✓ STORYLINES, 3 PREVIEW), Sheet / Live radio segment, Template select (F1/F2/F3 for football), "Print sheet" (sheet mode only), "Start game" → /games/[id]/mic-check.

Strip: "PREVIEW" + live: "This is exactly what you'll see during the game. Tap any player to try his box." / sheet: "The printable sheet: Valley Ridge offense. Use it as a backup or for prep." + "Start game runs a 30-second mic check first."

Body: GameBoard filling the rest (live: idle, one box open; sheet: sheet mode).

### G-List · Games

Toolbar: "Games", tabs UPCOMING / DRAFTS / PAST with counts, "Join a booth" → /games/join, "New game".

Upcoming columns: Date, Kickoff, Matchup, Sport, Board, Prep (tag), Partner, Preview + Start (red). Note: "Start is available on game day. Before that, it opens the mic check so you can test."

Drafts columns: Last edited, Matchup ("Harbor Prep vs. ?"), Sport, Date, What's missing (tags: "NEEDS HOME TEAM", "NEEDS DATE · STORYLINES NOT REVIEWED"), Continue, Delete.

Past columns: Date, Matchup, Sport, Names said, Rating ("4 / 5" or "NOT RATED"), Feedback, "Recap" / "Rate and review".

Empty per tab: Upcoming "No games coming up" / "Set up your next game: pick two teams, review storylines, and your board is ready." [New game]. Drafts "No drafts" / "Games you save before finishing setup show up here, with what's still missing." Past "No past games yet" / "After you call a game, its recap lands here: who you named most, which storylines you used, and your rating."

### G-Join · Join a booth

Field: "Code from your partner" (format ABC-123, uppercased as typed, letters and digits only, no O or I). "Find game".

Found: matchup blocks, When, Host, Booth ("1 of 2 partner seats open"), "You'll see Jed's board and storylines. Your mic runs alongside his: either voice opens boxes on both screens. You can change your own board size and layout." [Join the booth] → partner's live board; "Not this game".

Errors: wrong "No game with that code." / "Check it with your partner. Codes look like 7KQ-4MD: letters and numbers, no O or I." · ended "That game is over." / "Harbor Prep at Lark Hill ended Nov 20 at 9:42 PM. Codes stop working when the game ends." · full "This booth is full." / "Jed already has 2 partners. Ask him to remove one, then try again."

Side: "HOW A SHARED BOOTH WORKS": The host sets up the game and storylines. Up to 2 partners join with a code or link. Each of you uses your own laptop and mic. Audio is never stored, for anyone in the booth.

Guest view (G-Join-Guest): the normal live board with alert "Joined Jed's game · both mics on." / "Your voice and Jed's both open boxes." [Leave booth].

### R-Recap / R-Past · Recap and past game

Toolbar: breadcrumb (Recap / Past), matchup, meta "FRI DEC 4 · FOOTBALL · 2 H 41 MIN LISTENING · PARTNER: DANA ORTIZ", "Download game log" (CSV of boxes opened with times), past only: "Delete game".

Column 1 "NAMES SAID MOST · TOP 10": rank, #number name, bar in team color, count. "Counts boxes opened by voice. Taps aren't counted. 212 in all."

Column 2 "STORYLINES · n USED · n NOT USED": used rows with when ("1ST Q 9:12") and source; "Wrong fact?" opens inline form: "What's wrong?" (required: "Tell us what's wrong so we can fix it.") + "Where's the right number from? (optional)" + Send / Cancel + "We fix the fact, and tell you when it's fixed." After send: "SENT" tag. Not used rows also have "Wrong fact?".

Column 3: "HOW DID IT GO?" 1 to 5 radio buttons with ends "GOT IN THE WAY" / "COULDN'T CALL WITHOUT IT"; "Anything else? (optional)" textarea; Send → "Sent. Thanks." · Checkbox "Share a scrubbed game log", unchecked by default, explanation below · "GAME LOG" note.

Past (read-only): rating shown as "4 / 5", feedback quote, "Sent Dec 4, 10:05 PM.", checkbox disabled, no forms. Delete modal: "Delete this game?" / "The recap, rating and storylines for Harbor Prep at Valley Ridge go away. The teams stay. You can't undo it." [Cancel] [Delete game] → /games?tab=past.

Data: game, voice-open events grouped by player, storylines with usedAt, rating, feedback, wrongFact reports, shareLog flag.

### S-Settings · Settings

Left rail (not sticky): Account, Calibrate board size, Seat, Boards, Booth partners, Privacy. "✓ Changes save on their own" in toolbar for auto-saving sections.

Account: Name (required: "Add your name. It shows to booth partners."); Email (read-only: "You sign in with Google. To change this email, change it in your Google account."); Password change: Current, New (min 10: "Too short. Use at least 10 characters." / hint "At least 10 characters. A short sentence works.") [Change password]; [Sign out] [Sign out everywhere] "Everywhere also signs out any other laptop you've used."; Delete account: "Deletes your teams, games, pronunciations and recaps for good." [Delete account] → modal: "Delete your account?" / "This deletes 6 teams, 7 games, 212 pronunciations and every recap. You can't undo it." / "Type DELETE to confirm" (exact, case-sensitive: "Type DELETE in capital letters.") / [Cancel] [Delete account].

Calibrate: "Screens differ, so we size the board to your screen and how far you sit from it." 1 · Stretch to 10 cm ("Hold a ruler, or a credit card (8.6 cm wide), against the screen."): yellow box with ruler ticks, drag handle, − / range slider (250 to 620 px) / +, readout. 2 · How far you sit: 2 ft / 3 ft / 4 ft. 3 · Check it: "BASE TEXT n px · PRONUNCIATION n px · FITS ABOUT n BOXES ACROSS" and a live LBox at that size. Formula used in the design: pxPerMm = width/100; target base text height 4.8 / 6.2 / 7.6 mm for 2 / 3 / 4 ft; base = max(16, round(pxPerMm x target)); pronunciation = base x 1.55. "Smallest text on the live board stays at or above the base size."

Seat: three radio cards: PA ("Public address. Short, clean reads." SHOWS: NUMBER, NAME, PRONUNCIATION), Play-by-play ("You call the action. Quick facts at a glance." PRONUNCIATION, KEY STATS, STORYLINE), Color ("You add the story between plays." PRONUNCIATION, FULL STAT LINES, STORYLINES).

Boards: default template per sport (Football F1/F2/F3, Basketball B1/B2/B3, Ice hockey H1); Basketball home side: Home on the left / right, with a two-block diagram.

Booth partners: table Name, Email, Usually, Games together, Remove; "Add a partner by email" (email format: "That email is missing something. Check the part after the @.") [Add]; "They get an email to accept. They need their own free account."

Privacy: switch "Share a scrubbed game log after each game" (OFF by default) + explanation; "What we never keep" list (copy in section 4).

Data: user {name, email, authProvider}, calibration {boxWidthPx, seatFt}, seat, defaultTemplates, basketballHomeSide, partners[], shareLog.

### X-Alerts · Live board alerts

One strip under the board's top bar, in the layout flow so it pushes content down and never covers open boxes. No motion. Amber (#FFF4DB, border #B54708) for problems; paper (#F3EFE6, ink border) for information. Icon square, bold headline, one line of help, optional action, optional ×.

- Mic too quiet: "Too quiet to hear names." / "Move the laptop closer to the TV or turn up the mic input volume." / [Mic settings]
- Mic disconnected: "Mic disconnected." / "Plug it back in or pick another mic. Tapping a name still opens his box." / [Choose mic]
- Reconnecting: existing reconnect banner (status dot amber, "Reconnecting").
- Screen may sleep: "Screen may sleep." / "Set this computer to never sleep while you call." / ×
- Partner joined: "Dana Ortiz joined the booth." / "Both mics are on. Either voice opens boxes on both screens." / ×
- Partner left: "Dana Ortiz left the booth." / "Your mic keeps calling on its own." / ×
- Roster updated: "Harbor Prep roster updated." / "Added #44 Reyes and #45 Lam. They're on the bench and in the Roster tab." / ×
- Not listening: "Not listening." / "Press Start listening so names open boxes. Tapping still works." / [Start listening] (hidden once listening)
- Left full screen: "You left full screen." / "Your tabs and address bar are showing." / [Go full screen] / ×
- Guest: "Joined Jed's game · both mics on." / "Your voice and Jed's both open boxes." / [Leave booth]
- Only one alert at a time; priority: disconnected > reconnecting > quiet > not listening > full screen > partner/roster > sleep.

### X-System · System pieces

Toasts: success (4 s, optional action, e.g. "Harbor Prep football saved." [View team]); error (stays until dismissed: "Couldn't save your changes. Check your connection, then try again." [Retry]); info (4 s: "Draft saved. Find it under Games, Drafts."); undo (6 s: "Storyline hidden." [Undo]); board toast bottom center, 3 s: "Closed #22 CASTELLANO. X always closes the newest box." Pages: bottom right. One at a time. 200 ms fade, none with reduced motion.

Confirm modal: destructive (red band, confirm button names the action) and neutral (black band, e.g. "Leave without saving?" / "Your storyline edits haven't been saved." [Stay] [Leave]). Focus on Cancel, Esc closes, focus returns to the opener, backdrop click does nothing.

Empty states: the four in G-List and T-List above.

Skeletons: table rows and a board skeleton that keeps the real layout ("Loading Valley Ridge and Harbor Prep…"); show after 300 ms; no shimmer.

Offline: page banner under the header: "You're offline. Changes you make now won't save until you're back. We'll keep trying." Board: "No internet. Voice is paused. Tap any name to open his box. Voice comes back on its own."

Fields: default, filled, with hint, error required ("Pick a home team."), error format (email), error limit ("10 of 8 words. Shorten it so it fits on the board."), disabled ("Managed by your Google account."), error summary at top of form linking to fields. Validate on blur and submit, never per keystroke (except live word counters). Error = red text #B3261E + red border.

X-Browser (Use Chrome or Edge): kicker "YOU'RE USING SAFARI" (detected) or "THIS BROWSER ISN'T SUPPORTED YET"; "Open StatCast in Chrome or Edge."; body copy in section 4; [Get Chrome] [Get Edge] [Copy this page's link]; table WHAT WORKS WHERE: Chrome yes/yes, Edge yes/yes, Safari prep yes / live board [PLACEHOLDER: TESTING], Firefox yes/no, Phone or tablet view only/no; "You can still upload teams and review storylines here. Continue to my teams".

### Changed Part 1 to 3 screens

GameBoard (all live artboards): top bar "Full screen" is now a labeled button (highlighter background when not in full screen, "Exit full screen" when in it; calls requestFullscreen). Install nudge removed. New alert strip (above).

BS-MicCheck: end actions are [Go full screen and start] (primary, enters full screen then opens the live board), "Start in this window" (link), [Retry]. Tip: "Full screen hides your tabs and address bar. Press Esc to leave it."

W-Home: hero CTAs [Try it free] + "See it work" (→ /demo); line "FREE WHILE WE LAUNCH · SIGN UP WITH GOOGLE · CHROME OR EDGE ON A LAPTOP"; "App or browser" section replaced by "WHAT YOU NEED · NOTHING TO INSTALL" (A laptop / Chrome or Edge / Internet / A mic) + full screen tip; FAQ "What do I need?"; closing CTA [Try it free] + "See it work".

W-How, W-Demo, SiteHeader: "Get the app" → "Try it free"; secondary "See it work". W-How step 4 says "go full screen".

O-Flow: steps About you → Template → Try it → Done ("STEP n OF 3"); install step removed; Try it adds "Tip: Full screen (top right of the board) hides your tabs and address bar."; Done summary row "BROWSER · Chrome on a laptop" replaces the app row.

A-Home: install banner removed; new-user aside gains "WHAT YOU NEED ON GAME NIGHT" (Laptop, Chrome or Edge, Internet, A mic) + "Full screen hides your tabs and address bar."; links now go to real screens; last game line no longer shows a score.

AppHeader: nav links go to /home, /teams, /games, /settings; "New game" → /games/new.

## 3. COMPONENTS

GameBoard: mode (live|sheet) · sport (football|basketball|hockey) · tpl (F1|F2|F3|B1|B2|B3) · poss (vr|hp) · unit (vr-off|vr-def|hp-off|hp-def|bb, sheet) · status (listening|idle|reconnecting) · stories (bool) · open (comma ids, newest last; max 3) · order (pronunciation-first|surname-first) · fs (base font size, default 18px live / 13px sheet) · practice (off|on|done) · tab (board|roster|schedule|notes) · toast (text) · alert (""|quiet|disconnected|sleep|partner-in|partner-out|roster|notlistening|fullscreen|guest) · onOpen(ids) · onListen() · nextHref, nextLabel (practice done button). Behaviors: pick moves a player to newest; X/close removes newest with toast; same surname shows first names; when a newly opened player is on the other side it flips possession; Flip possession button (Tab); Full screen button; storylines rail 22% wide grouped by team then THE GAME, headline 1.35em; bench chips for backups; boxes never animate.

LBox: p (player) · open · newest · chip · dir (dr|dl|ur|ul) · order · showPos · role · z · fs · onPick · onClose. Rest: number floated left, pronunciation (28px at 18 base) or LAST in caps. Open overlay 19em wide; newest gets #FFE97A + heavy border + "X Wrong player".

AppHeader: active (home|teams|games|settings|none) · showNew (bool).

SiteHeader: active (home|how|demo|faq|signin|none). Links: How it works, Demo, FAQ, Sign in, [Try it free]. Wraps on phone.

SiteFooter: Privacy, Terms, Contact, "Built in the booth · © 2026 [PLACEHOLDER: name]".

O-Flow: step (about|template|try|done) · sport (football|basketball) · aboutErr (bool).

T-Upload: step (drop|reading|review|saved) · err (none|unreadable|empty|toobig|wrongteam) · embed (bool; hides AppHeader, narrows padding, adds close ×) · onClose.

W-Auth: mode (signin|signup|forgot|check|reset) · err (none|wrong-password|exists|too-many|bad-email|weak|expired).

W-Legal: doc (privacy|terms). Sticky table of contents at desktop; not sticky under 760px container width.

W-Contact: state (empty|error|sent).

A-Home: user (new|returning).

T-List: state (list|empty|loading|nomatch). T-Detail: tab, sport, confirm. G-New: err (none|missing|same), panel. G-Storylines: state (normal|editing|empty). G-Preview: mode. G-List: tab, empty. G-Join: state (enter|found|wrong|ended|full). R-Recap: mode (recap|past), wrong, confirm. S-Settings: section, confirm. X-System: piece (toasts|modal|empty|skeleton|offline|fields).

Shared styles (same CSS in every signed-in screen): .bt primary red button (44px min) · .bt.dk ink button · .gh outline button · .gh.dg danger outline · .nn underlined text button · .band black section band · .box white box with 2px ink border · .tbar toolbar · .tb table (12px mono headers, 44px rows, sticky header) · .tag mono tag in currentColor · .in input (44px, 2px ink border, highlighter focus ring, .bad red) · .err / .hint · .cell inline table input · .seg segmented control · .tab tab with red underline · .scrim + .modal · .sk skeleton bar.

## 4. COPY (user-facing promises, word for word)

Pricing: "Free while we launch."

Files: "Files are read, then deleted. We never store them." · "The original files are already deleted. Only this table is saved." · "The 3 files you uploaded are deleted." · Settings: "Uploaded files are read, then deleted. We keep the roster rows you approve, not the files."

Audio: Settings: "Audio is never stored. It's streamed for speech recognition only while the board is listening." · Join: "Audio is never stored, for anyone in the booth." · Recap: "No audio: we never stored any." · Website FAQ: "No. Audio is never stored. It's only streamed for speech recognition while the board is listening."

Game log opt-in: Recap: "Share a scrubbed game log" + "Sends which boxes opened and when, with player names replaced by numbers, so we can catch names it missed. Off unless you check it." · Settings: "Share a scrubbed game log after each game" + "When on, we get which boxes opened and when, with player names replaced by numbers. It helps us catch names the board missed. Off by default. Turn it off any time."

Selling data: "We don't sell your data."

Storylines: "Built from your uploads. Facts can't be made up, but check them." · "Blank means the upload didn't have it. We never fill in a number." · "We don't guess."

Wrong facts: "We fix the fact, and tell you when it's fixed."

Deletion: team "This removes 48 players, their pronunciations, stats and schedule. You can't undo it." · game "The recap, rating and storylines for [game] go away. The teams stay. You can't undo it." · account "This deletes [n] teams, [n] games, [n] pronunciations and every recap. You can't undo it."

Browser support: "Open StatCast in Chrome or Edge." / "The live board listens to your mic and turns names into boxes. Right now that only works reliably in Chrome and Edge on a laptop. Both are free, and your account works the same in either." · Home: "CHROME OR EDGE ON A LAPTOP" · What you need: "A laptop with Chrome or Edge, internet and a mic. The built-in one works. Nothing to install."

Full screen: "Full screen hides your tabs and address bar." · "Press Esc to leave it."

Partners: "They get an email to accept. They need their own free account."

## 5. CHANGES TO EARLIER PARTS (website, not app)

Removed artboards: O-Install-Chrome, O-Install-Safari, O-Install-Done (install step), A-Home-Installed (home without banner), BS-Live-Browser (board install nudge).

GameBoard: removed the "browser" install-nudge prop and strip; Full screen is now a labeled, highlighted button; added the alert prop (9 alerts) including "fullscreen". Affects every BS-* live artboard, W-Home, W-Demo, P-Home, P-Demo, O-Template, O-Try, G-Preview.

BS-MicCheck: final action is "Go full screen and start"; "Start in this window" secondary; full screen tip added.

W-Home (and P-Home): "Get the app" → "Try it free" (hero and closing CTA); secondary "See it work" → /demo; mono line now "CHROME OR EDGE ON A LAPTOP"; "App or browser" section replaced with "What you need"; FAQ "Do I have to install it?" → "What do I need?".

W-How (and P-How): CTAs renamed; step 4 "go full screen".

W-Demo (and P-Demo): sticky bar button "Try it free"; removed "or use it in your browser".

SiteHeader: "Get the app" → "Try it free" (affects every website page and phone artboard).

O-Flow and all O-* artboards: install step removed; progress is ABOUT YOU, TEMPLATE, TRY IT, DONE; step labels "OF 3"; Done summary shows browser instead of app; full screen tip on Try it.

A-Home, A-Home-New: install banner removed; "What you need on game night" strip added to the new-user aside; links wired to T-, G-, R- screens; last game shows no score.

AppHeader: nav and New game now link to real screens.

T-Detail: no speaker icon on pronunciations (the earlier draft had one).

Conflicts still open: W-Auth sign-up aside and W-Demo bar say "about 15 minutes"; Privacy policy text mentions the website demo uses the browser's speech service (still true).

## 6. OPEN QUESTIONS (my guess in brackets)

1. Is a team one school in one sport? [Yes: Valley Ridge football and Valley Ridge basketball are separate teams.]
2. Upload limits. [20 MB per file, 10 files at a time; PDF, JPG, PNG, HEIC, XLSX, XLS, CSV, TXT.]
3. Can you save a team with unresolved flags? [Yes; the button says how many are unchecked.]
4. Do we store the detected team name and match future uploads to it? [Yes, used for the "different team detected" check.]
5. Hockey and other sports' templates. [Hockey gets one template, H1 Lines and pairs. Volleyball and baseball have stats tables but no board templates yet.]
6. Girls' and boys' teams. [Sport label carries it, e.g. "Girls volleyball".]
7. Do we capture final scores? [No. Recaps and lists show matchup only. Schedules show scores from uploads.]
8. How storylines get ranked by default. [Milestones and streaks first, then leaders, then series; top 5 pinned.]
9. Storyline headline limit. [8 words, hard limit on save.]
10. How many storylines fit on the board rail. [Up to 8 pinned.]
11. Booth partners: max 2, need their own account, code expires when the game ends, codes exclude O and I. [All yes.]
12. Can a partner change the board layout? [Size and layout on their own screen yes; storylines no.]
13. "Start" on upcoming games before game day. [Opens the mic check so you can test.]
14. Names-said count. [Voice opens only, not taps.]
15. Game log download format. [CSV of box opens with timestamps, no audio.]
16. Wrong-fact reports: who fixes them and how the user hears back. [We fix it and email them.]
17. Calibration formula and default. [See S-Settings; default 378 px for 10 cm (96 dpi), 3 ft.]
18. Seat setting per game as well as default. [Default in Settings; changeable per game later.]
19. Basketball home side default. [Home on the left.]
20. Password rules. [At least 10 characters; 3 wrong tries then a 15-minute lockout; reset links last 30 minutes.]
21. Email change for Google accounts. [Not in StatCast; change it in Google.]
22. Delete account confirmation. [Type DELETE, case-sensitive.]
23. Safari support. [Unknown until tested in code: X-Browser shows [PLACEHOLDER: TESTING]. Firefox: no live board.]
24. Phones and tablets. [View only; no live board.]
25. What happens offline mid-game. [Voice pauses; taps keep working; it reconnects on its own.]
26. Alert priority when several fire at once. [disconnected > reconnecting > quiet > not listening > full screen > partner/roster > sleep.]
27. Toast timings. [Success and info 4 s, undo 6 s, board 3 s, errors stay.]
28. Legal entity, address, domain, providers (hosting, speech, email, analytics), effective dates, CCPA process, age policy. [All [PLACEHOLDER].]
29. "About 15 minutes from roster to board." [Keep only if true.]
30. Product name. [StatCast everywhere in the designs; keep it in one constant.]

## 7. NOT DONE

- Phone (390) versions of signed-in pages. The prompt says signed-in pages are 1440 x 900 and the product is laptop-only; X-Browser covers phones.
- Real drag-and-drop on storylines: designed as move up / move down buttons on each row (keyboard-accessible). Build drag on the same handle.
- Hockey, volleyball and baseball live boards beyond what Part 1 had (hockey number lookup only). Volleyball and baseball exist only as team stats tables.
- Per-game seat override UI (only the Settings default is designed).
- Email templates (partner invite, wrong fact fixed, password reset).
- Nothing on the canvas has been checked visually in a browser. Layouts and fits are estimates; check them on the canvas before building.
