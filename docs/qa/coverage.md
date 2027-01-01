# QA coverage

Every page, button, form, API route, upload type, sport and print view, and whether someone has used it in a real browser. Started Dec 30, 2026.

- **untested**: nobody has tried it yet in this pass.
- **passed**: used in a real browser (or called for real, for an API route), with the console, network and server log watched.
- **stub**: works with a stand-in for an outside service. Not the same as passed.
- **blocked**: couldn't be tested here, with the reason.

Bugs are in [bugs.md](bugs.md).

## Public pages

| ID | What | Status | Notes |
|---|---|---|---|
| PUB-1 | Landing `/`: hero, See a demo, Sign in / Create an account, demo board, comparison table, how it works, your own board, Privacy line | passed | Bug 64; the demo, every link and button |
| PUB-2 | Landing on a phone: Send to my laptop, Copy link | passed | Send to my laptop and Copy link; bug 67 |
| PUB-3 | `/privacy`, `/terms`, `/about`: section links, links between them | passed | Every link goes somewhere |
| PUB-4 | `/contact`: topics, name, email, message, Send, Send another, bad input | passed | Empty, bad email, too long, double click, six in an hour, offline; bug 65 |
| PUB-5 | Bottom bar: name, Privacy, Terms, Contact, About, Instagram, signed in and out | passed | Signed in and out |
| PUB-6 | A page that isn't there, and one that broke (`not-found`, `error`) | passed | Made-up and other people's addresses, signed in and out |
| PUB-7 | `/unsubscribe`: good link, bad link, turn back on | passed | Good, cut short, swapped, none, offline, refreshed, a scanner, a mail app's own button; bug 66 |
| PUB-8 | Old links: `/auth/verify`, `/reset-password`, `/login`, `/games/:id/mic-check` | passed | Bug 59: /login and friends |

## Sign-in and accounts

| ID | What | Status | Notes |
|---|---|---|---|
| ACC-1 | `/sign-in`: email link, bad email, Send it again, Use a different email | passed | Bad and odd emails refused with a reason; caps and spaces fine |
| ACC-2 | Sign-in link: works once, used twice, expired, wrong | passed | Used and expired links, Send it again, double click |
| ACC-3 | Continue with Google | blocked | No Google key here. The button, and what it says when Google doesn't start, are tested; the sign-in itself isn't |
| ACC-4 | Password and reset (there are none: links explain) | passed | Old password and reset links say Passwords are gone, with Sign in |
| ACC-5 | `next=` after sign-in, only to this site | passed | 11 addresses, evil ones too: never leaves the site |
| ACC-6 | Session expired, on every kind of page and mid-edit | passed | Every save tried signed out: bugs 55, 56 |
| ACC-7 | Sign out, and sign out in another tab mid-edit | passed | Signed out in another tab mid-edit: says so, keeps what's typed, saves after signing in again |
| ACC-8 | `/join` card codes: valid, invalid, used, not dropped yet, odd typing, too many tries | passed | By hand: 10 wrong codes, a card not dropped yet, 13 odd typings, own code again, second card, someone else's, 12 tries. Bugs 57, 58 |
| ACC-9 | Founding notice on Home | passed | Shown once after a card sign-up, gone after Continue |
| ACC-10 | `/continue-on-laptop` (phone): email to laptop, Copy link, look around | passed | Email, copy, reminder, look around, the link used twice; bug 67 |
| ACC-11 | `/use-chrome` (Firefox and others) | passed | Twelve browsers by their names, Firefox's page and its Copy; bug 67 |
| ACC-12 | Delete my account | passed | Cancel, offline, double click, another tab open, Back, the same email again; nothing left in the database; bug 68 |
| ACC-13 | One account can't see or change another's pages | passed | 8 pages with an id, plus every address that takes one, opened as a second account: Page not found, nothing shown |
| ACC-14 | One account can't see or change another's data through the API | passed | Every API route and all 26 server actions called with another account's ids, signed out, from another site, and as a booth partner. Nothing changed, nothing shown |
| ACC-15 | `/admin`, `/admin/codes`: 404 for everyone else | passed | Not found for everyone else, signed in or not |

## Onboarding

| ID | What | Status | Notes |
|---|---|---|---|
| ONB-1 | `/welcome`: name, sports, Other, roles, Continue, Not now | passed | Blank name, other sports, double click, jumping ahead |
| ONB-2 | `/welcome/how-heard`: every choice, its follow-up, Continue, Not now | passed | Every follow-up, offline, double click; bug 68 |
| ONB-3 | `/welcome/practice`: Turn on mic, three names, tap, Skip, Continue | passed | Taken out on Dec 31. Tap and Skip by hand; the mic with a stand-in for the speech service (e2e) |
| ONB-4 | `/welcome/roster`: drop, choose, paste, ask, Build my board, Yes, Something's off, Not now | passed | Pasted greeting, pasted roster read for real, color question, Yes, Something's off |
| ONB-5 | Refresh, Back and jumping ahead during onboarding | passed | Refresh, Back and later steps typed in by hand |

## Home and profile

| ID | What | Status | Notes |
|---|---|---|---|
| HOM-1 | `/home` before any team, before any game, and after games | passed | Nothing yet, one team, scheduled, live, ended |
| HOM-2 | First-game checklist | passed | Each step ticks off as it's done |
| HOM-3 | Resume, Test board, Invite, Print, Edit, Start game, View all games | passed | Each button from Home and from Games; bug 61 |
| HOM-4 | Home on a phone | passed | Bugs 61 and 62 |
| HOM-5 | Profile: name, sports, roles | passed | Bugs 55 and 63 |
| HOM-6 | Profile: analytics over each period | passed | Each period, with and without games |
| HOM-7 | Profile: Light and Night booth | passed | Stays after a reload and on another laptop |
| HOM-8 | Profile: reminder, recap and tips switches | passed | Each switch saves |
| HOM-9 | Profile: subscription | passed | Early access, and with a founding card |
| HOM-10 | Profile: your boards, sign out | passed | Signing out in another tab too |

## Upload: file types

| ID | What | Status | Notes |
|---|---|---|---|
| TYP-1 | PDF | passed | All 14 players with 0 and 00 apart, saved |
| TYP-2 | Scanned PDF | passed | Real AI, saved |
| TYP-3 | Word .docx: table, tabs, bullets, text boxes | passed | Table, tabs and bullets (Last, First) saved right; text boxes by unit test |
| TYP-4 | Word .doc | passed | Reads with the real AI (table, 0 and 00 apart) |
| TYP-5 | Excel .xlsx | passed | Roster and stats sheets both read |
| TYP-6 | Excel .xls | passed | Turned away by name, with how to save as .xlsx (Jed's Dec 1 call: no .xls) |
| TYP-7 | CSV and TSV | passed | Asks for the team, since a CSV doesn't say |
| TYP-8 | Plain text | passed | Real AI |
| TYP-9 | RTF | passed | Real AI |
| TYP-10 | OpenDocument .odt and .ods | passed | Turned away by name, with what to do |
| TYP-11 | PowerPoint | passed | Turned away by name, with what to do |
| TYP-12 | JPG, PNG, WebP screenshot | passed | PNG, JPG and WebP |
| TYP-13 | GIF, BMP, TIFF, AVIF | passed | GIF, TIFF, AVIF read with the real AI; BMP says to save as JPG or PNG |
| TYP-14 | HEIC | passed | Real AI |
| TYP-15 | Sideways photo, with and without its rotation tag | passed | Both |
| TYP-16 | Pasted text | passed | Pasted onto the page |
| TYP-17 | Pasted picture | passed | Pasted PNG |
| TYP-18 | Picker, drag and drop, help text and server agree | passed | One list, and a test that reads a file of each kind |

## Upload: trouble

| ID | What | Status | Notes |
|---|---|---|---|
| TRB-1 | Wrong extension | passed | Word named .pdf, .doc named .docx, PNG named .jpg, CSV named .xlsx all read |
| TRB-2 | Empty file | passed | Says there's nothing in it |
| TRB-3 | Corrupt or cut-off file | passed | Says it's damaged and what to do |
| TRB-4 | Password-protected PDF, Word, Excel | passed | Says it has a password; print-locked PDFs read |
| TRB-5 | Over 20 MB; over 90 MB together; more than 10 files | passed | Said before sending; good files still go |
| TRB-6 | 30 pages | passed | 30, 101 and 250 pages |
| TRB-7 | The same file twice | passed | One team, each player once |
| TRB-8 | Several files at once | passed | Roster, stats, schedule and a photo of the sky: all used, the sky named |
| TRB-9 | Roster, stats and schedule in one file | passed | 14 players, 14 with stats, 10 games |
| TRB-10 | Both teams in one file | passed | Asks which first; both saved; both lines filled on Create Game |
| TRB-11 | Stats with no roster (Todd's PDF) | passed | Asks to build the roster from it |
| TRB-12 | Schedule with no roster | passed | Says it's a schedule |
| TRB-13 | Something that isn't any of them | passed | Says what it looks like |
| TRB-14 | Wrong team | passed | Nothing changed; says it's another team's |
| TRB-15 | Wrong sport | passed | Turned away, nothing changed |
| TRB-16 | Last season's file | passed | Says the season, on a new team and an old one |
| TRB-17 | Cancel halfway | passed | Cancel |
| TRB-18 | Refresh or leave mid-upload | passed | Nothing half-saved |
| TRB-19 | Retry after a failure | passed | Try again |
| TRB-20 | Double-click and double drop | passed | One team |
| TRB-21 | File dropped outside the box | passed | Counts near a box; ignored elsewhere |
| TRB-22 | Offline, server error, AI down, over the limit | passed | Offline, 500, 502, cut, 429 |

## Upload: every place that takes one

| ID | What | Status | Notes |
|---|---|---|---|
| PLC-1 | Onboarding screen 3 | passed | Onboarding e2e and by hand |
| PLC-2 | Teams, no teams yet | passed |  |
| PLC-3 | Teams, Add a team | passed |  |
| PLC-4 | Create Game, Add the other team | passed | Fills both teams from one file |
| PLC-5 | A team's page: roster, stats, schedule | passed | All three kinds |
| PLC-6 | A team's page: New roster, Add to this roster, Cancel | passed | Says who comes off and what changes; Cancel keeps everything |
| PLC-7 | Boards: upload a board | passed | 21 wrong files with the real reader: all answered, none spins. Bug 75 |

## Teams and players

| ID | What | Status | Notes |
|---|---|---|---|
| TEA-1 | `/teams`: rows, sort by every column, search, stale warning, Delete, Undo | passed | Sorts, search without accents, delete, undo |
| TEA-2 | `/teams/:id`: edit every cell, Escape, Enter, Tab | passed | Every cell; refused edits keep the typing |
| TEA-3 | Add player, Delete player, Undo, Redo (buttons and keys) | passed | 100 rows, quick deletes, undo by key |
| TEA-4 | Team color, coach, storylines (add, edit, remove), team info boxes | passed |  |
| TEA-5 | Duplicate numbers, no number, 0 and 00 | passed | Shared numbers noted; 0 and 00 apart; #22 is 22 |
| TEA-6 | Two players with one last name, one-word names, very long names | passed | One name in either box |
| TEA-7 | Accents, apostrophes, hyphens, suffixes, "Last, First" | passed |  |
| TEA-8 | 5 players, 40 for baseball, 100 for football | passed | 5, 40 and 100 |
| TEA-9 | Missing stats, zero games played | passed | Shows Add stats; no zeros made up |
| TEA-10 | A newer roster over edits made by hand | passed | Storylines, pronunciation kept; the rest listed first |
| TEA-11 | The same player in two teams; a team with no players | passed | Same roster in two teams, and a team with nobody on it |
| TEA-12 | Edits while signed out or offline | passed | Both keep the typing and say why |

## Games

| ID | What | Status | Notes |
|---|---|---|---|
| GAM-1 | `/games/new`: both teams, search, neutral site, date, time, Schedule game, Start game now | passed | Real browser and e2e |
| GAM-2 | Same team twice, no opponent, no teams, two sports | passed | Bug 29 |
| GAM-3 | Past date, no date, no time, time zones, daylight saving | passed | Empty and skipped times (clock change) included. Bugs 32 and 45 |
| GAM-4 | Same or similar names | passed | e2e createGame |
| GAM-5 | Storylines: Review, pin, unpin, move, edit, hide, show again, add your own | passed | Bug 33 |
| GAM-6 | Edit a scheduled game, unsaved changes, Save changes | passed |  |
| GAM-7 | `/games`: sort, search, reminder switch, Delete, Undo, completed games | passed | Sorted 2 lists by every heading |
| GAM-8 | Start game on another day: Start it now, Not now | passed | Bug 45 |
| GAM-9 | Edit or delete a team that has a game | passed | Bugs 30 and 31 |
| GAM-10 | `/games/:id/invite`: Copy link, Email it, Remove, Make a new link | passed | Bugs 34 to 36 |
| GAM-11 | `/join/:token`: signed out, signed in, full, ended, host's own link | passed | Bugs 34 to 36 |
| GAM-12 | Double submits | passed | Schedule, Start, End, Save board and Delete double-clicked: one of each |

## Boards

| ID | What | Status | Notes |
|---|---|---|---|
| BRD-1 | Basketball: Boxes, Rows | passed | 14 a side |
| BRD-2 | Football: Boxes, Rows, both tabs | passed | 60 and 100 a side |
| BRD-3 | Baseball: Boxes, Rows, 40 players (the known suspect) | passed | 40 a side, 3 open. Bug 27 |
| BRD-4 | Volleyball: Boxes, Rows | passed | 14 a side |
| BRD-5 | Ice hockey: Boxes, Rows | passed | 22 a side |
| BRD-6 | Other sports: number rows | passed | Soccer, 20 a side |
| BRD-7 | Every design in "start from one of our designs" | passed | All 22 designs, 4 sizes |
| BRD-8 | `/my-board`: upload, preview, name, save, use, edit, rename, delete | passed | Real AI. Bug 43 |
| BRD-9 | Edit a board: move, wider, narrower, remove, notes, Redo, Undo | passed | Real AI. Bug 44 |
| BRD-10 | An odd uploaded board, with more columns than expected | passed | Bugs 27, 28, 39, 40, 93, 94, 95 |
| BRD-11 | Open 1, 2, 3 and 4 players on each | passed | The 4th closes the oldest |
| BRD-12 | Compare, schedules, Flip teams, drag, resize, remove, Undo, Put back | passed | 6 sports, real games, kept after a reload |
| BRD-13 | Check things off | passed | Kept after a reload |
| BRD-14 | 1280x720, 1280x800, 1366x768, 1440x900, 1920x1080, and browser zoom | passed | Every size, and 80% to 200% zoom |

## Live game

| ID | What | Status | Notes |
|---|---|---|---|
| LIV-1 | Mic screen, Turn on my mic, blocked, no mic, Try again | stub | Real browser mic permissions with a fake mic: our screen, blocked with the steps, none plugged in, another app has it, last time's headset gone (bug 50) |
| LIV-2 | Names said: first, last, both, similar, mispronounced | stub | 45 spoken lines with a stand-in for Deepgram, the real matcher: similar, shared, first, both and misheard names. What it misses is on Jed's list |
| LIV-3 | Numbers with and without a cue | stub | Numbers need a word beside them (number, a position, the team); 0 and 00 told apart |
| LIV-4 | Fast speech, crowd noise, long silence | stub | 60 names in 3 seconds, crowd noise at low confidence, the warning after 75 quiet seconds; bugs 51 and 52 |
| LIV-5 | Mic unplugged, switched | stub | Unplugged, plugged back in, switched to another in the menu while listening |
| LIV-6 | Wifi drops and comes back | stub | Drops, stalls, no key, refused, signed out, limited, down: says so and comes back by itself (bug 48) |
| LIV-7 | Laptop sleeps | stub | Tab frozen 15 s, as when a laptop sleeps, with its connection dropped: listening again within 4 s |
| LIV-8 | Refresh mid-game, Resume | passed | The board comes back, tiles closed, mic off until pressed; Resume from Home and Games |
| LIV-9 | Two tabs | passed | Each tab keeps its own tiles; ending in one leaves the other working, and ending there too lands on the recap |
| LIV-10 | A full game's length | stub | 9,000 lines, more than a 2.5 hour game: memory from 14.6 to 17 MB, no slower, recap and both downloads right |
| LIV-11 | Open a player by hand when listening fails | passed | By click, and by Find a player, with the connection down, refused, offline and the mic off |
| LIV-12 | Keys: Esc, X, Tab, 2, 3, Undo | passed | Bug 52. Football's Tab, and Ctrl+Z after taking a player off |
| LIV-13 | ... menu: audio, Refresh info, boards | passed | Find a player, switch mic, Refresh info, Upload your own board |
| LIV-14 | Full screen | passed | In and out |
| LIV-15 | Test board, Done testing | passed | Counts nothing, Done testing goes back to Games, the game stays scheduled |
| LIV-16 | End game, Keep calling, recap | passed |  |
| LIV-17 | Edit a team or game while it's on | passed | A new last name in the team table shows, and is listened for, after Refresh info; tiles close, as decided Dec 5 |
| LIV-18 | Booth partner: joins, opens, leaves, host ends | passed | Join, both ways by tap and voice in about 0.1 s, partner offline and back, host ends: the partner can continue alone |

## After the game

| ID | What | Status | Notes |
|---|---|---|---|
| REC-1 | `/games/:id/recap`: names said, missed, Fix pronunciation, Teach it | passed | Taught a misspelling the mic wrote, and the next game opened the right player on it |
| REC-2 | Final score | passed | Bug 53 |
| REC-3 | Download players, Download what the mic heard | passed |  |
| REC-4 | Set up your next game, Print board, Invite | passed |  |
| REC-5 | Refresh, Back, open tomorrow, open another's | passed | Another account gets Page not found on the recap, live, print, invite, test and booth pages |

## Print

| ID | What | Status | Notes |
|---|---|---|---|
| PRI-1 | Basketball: My board, Partner sheet | passed | Bugs 37 and 38 |
| PRI-2 | Football: My board, Partner sheet | passed | Readable up to about 25 a side. At 60 to 100 a side the type is 3 points: a decision for Jed |
| PRI-3 | Baseball, 40 players: My board, Partner sheet | passed | Small at 40 a side (4 to 5 points): same decision |
| PRI-4 | Volleyball: My board, Partner sheet | passed |  |
| PRI-5 | Ice hockey: My board, Partner sheet | passed |  |
| PRI-6 | An uploaded board and a design | passed | Bugs 39 to 41 |
| PRI-7 | No players, missing stats, long names | passed | Bug 42 |

## Emails (stubbed: written to a file, never sent)

| ID | What | Status | Notes |
|---|---|---|---|
| EML-1 | Sign-in, continue on laptop, invite | stub | Read and followed every link; written to a file here, never sent |
| EML-2 | Day before, before the game, recap, tips, season | stub | The real job run at five moments, each email read and looked at; written to a file here, never sent |
| EML-3 | Turned off by its switch and by its link | passed | Each switch off by link, one click and profile; bug 66 |

## Browsers and devices

| ID | What | Status | Notes |
|---|---|---|---|
| BRW-1 | Chrome | passed | Chromium: every page, every flow in this file |
| BRW-2 | Safari (WebKit) | passed | Safari's engine (WebKitGTK 2.52): sign-up to print, all 6 boards, 21 uploaded designs, paper from its own print; bugs 70, 72 and 79. Three uploaded designs with very long names still lose a few letters there. Not a real Mac, and no mic there |
| BRW-3 | Firefox | blocked | No Firefox here. With Firefox's name in Chromium: the 'use Chrome or Edge' page shows, with the link copied or shown |
| BRW-4 | Phone and tablet | passed | Every page at phone and tablet widths; bugs 61 to 63 |
| BRW-5 | Keyboard only | passed | A whole game with no mouse, sign-up to recap; focus always visible; bug 69 |
| BRW-6 | Zoom 80% to 200% | passed | Bugs 61, 62 and 63 |
| BRW-7 | Back, forward and refresh on every page | passed | Seventeen pages: refresh, Back and Forward, and Back after clicking through |

## API routes

| ID | What | Status | Notes |
|---|---|---|---|
| API-1 | `POST /api/uploads/read` | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |
| API-2 | `POST /api/onboarding/first-team` | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |
| API-3 | `PATCH DELETE /api/teams/:id` | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |
| API-4 | `POST /api/teams/:id/players` | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |
| API-5 | `PATCH DELETE /api/teams/:id/players/:playerId` | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |
| API-6 | `POST /api/teams/:id/upload` | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |
| API-7 | `GET /api/teams/:id/names` | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |
| API-8 | `POST /api/games` | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |
| API-9 | `PATCH DELETE /api/games/:id` | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |
| API-10 | `GET /api/games/:id/log.csv` | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |
| API-11 | `GET /api/games/storylines` | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |
| API-12 | `POST /api/my-board/read` | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |
| API-13 | `GET PATCH DELETE /api/account` | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |
| API-14 | `POST /api/deepgram/token`, `/check-keyterms` | stub | Refuses who it should; the speech service itself is blocked here, so its answer is a stand-in |
| API-15 | `GET /api/booth/:gameId/events`, `POST .../opens`, `.../mic` | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |
| API-16 | `POST /api/contact`, `/api/events`, `/api/unsubscribe` | passed | Asked directly: other sites 403, garbage 400, unknown events 400, an account claimed in the body refused |
| API-17 | `POST /api/cron/emails`, `GET /api/stats/today`, `/api/health` | passed | No key, wrong key and signed in: 404. Health 200, and 503 with the database down |
| API-18 | Server actions: welcome, how-heard, roster, practice, live, start, recap, invite, join, my-board, feedback, codes | passed | Used all through the pass; signed out, from another site and as another user it changes nothing and says nothing |

## Whole run, start to finish

| ID | What | Status | Notes |
|---|---|---|---|
| RUN-1 | Basketball | passed | Three runs with three sets of made-up files, sign-up to coming back the next day, real AI reading; the last found nothing new |
| RUN-2 | Football | passed | Same. Small print on paper at 60 players and up: see the pull request |
| RUN-3 | Baseball | passed | Same, softball too. 40 a side prints small |
| RUN-4 | Volleyball | passed | Same, with an old .doc roster |
| RUN-5 | Ice hockey | passed | Same, with an Excel stats sheet and a pasted-text opponent |
| RUN-6 | A sport without its own board | passed | Soccer: same |

## Odd things

| ID | What | Status | Notes |
|---|---|---|---|
| ODD-1 | Steps in the wrong order | passed | Every address a new user could try, before having a team or a game |
| ODD-2 | Instructions ignored, labels misread | passed | Ten odd pastes, wrong things in every team box, files dropped where there's no upload. Bugs 75 to 77 |
| ODD-3 | Anything else found on the way | passed | Wrong order, misread labels, half-typed forms, two tabs: see bugs.md |
