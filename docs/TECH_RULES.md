# Tech rules

Non-negotiable. A change that breaks one of these does not merge. `docs/SPEC.md` always wins on what the product does and how it looks; if a spec line would break a rule here, ask Jed before building it.

## The rules

1. **The live board path is synchronous.** Mic, then Deepgram, then the matcher in the browser, then the board. Nothing on that path may `await`, fetch or touch storage (that includes the function that handles Deepgram results and everything in `SpotterEngine.process`). Everything the game needs is loaded before the mic turns on.
   - Opening a tile is a direct DOM write, not a React render: every tile is drawn hidden before the mic turns on, and opening one only flips `hidden` and `data-` attributes.
2. **The live board has no animation.** Tiles appear, open, move and resize instantly, never animated. (Jed, Dec 3: the user picks one of three board layouts, and two of them move or resize resting tiles when one opens. Before that, tiles never changed size once shown.)
3. **Uploaded files are parsed in memory and never stored.** No disk, no object storage, no logging of file contents or extracted text. **Audio is never stored or sent anywhere except Deepgram's live stream.**
4. **Analytics carry codes and counts only:** never player names, jersey numbers, transcripts, heard words or file contents. Errors and log lines follow the same rule.
5. **AI calls only go to providers that keep nothing and don't train on prompts:** OpenRouter with `provider: { zdr: true, data_collection: "deny", require_parameters: true }` on every request, and no `temperature`. Rosters name minors. Never relax it.
6. **API keys stay on the server.** `DEEPGRAM_API_KEY`, `OPENROUTER_API_KEY`, `RESEND_API_KEY` and the database URLs are read only in server code. The browser only gets a short-lived Deepgram token, and only `NEXT_PUBLIC_*` values reach it.
7. **Every database query is scoped to the signed-in owner, and identity always comes from the session**, never the request body. A query that takes an id from the request also filters by the owner, and someone else's id is a 404. (This covers every query that reads or writes an owner's data. The health check, migrations and the cleanup timer touch no one account and are exempt, and so are the game-day email job's reads in `lib/server/repo/emails.ts`, which find whose emails are due and then read each recap owner-first.)
8. **The screen wake lock stays on during a live game** (`lib/audio/useWakeLock.ts`).
9. **Never change the matcher's scoring or thresholds without asking Jed.** Import its functions instead. The engine (`lib/matching/`, `lib/deepgram/`, `lib/audio/` and the mic worklet `public/pcm-capture-worklet.js`) changes only with Jed's say-so, and each change gets its own tests and a new line in `test/fixtures/g1-v3.sha256`; `test/g1Ported.test.ts` fails otherwise. A hook (`.claude/hooks/protect-ported.mjs`) refuses edits under the three folders.
10. **The live board is tested with Playwright's fake microphone playing recorded calls with made-up names** (`e2e/fixtures/README.md`). Never a real roster and never a real person's voice.

## Also binding (carried over from the old CLAUDE.md)

- **A bare number never fires.** A number reaches the board only with a cue beside it ("number", a surname or a team). Scores, clocks, downs and stats are vetoes in `lib/matching/numbers.ts`.
- **The browser game log stays in the browser**, except through the announcer's own Download and the scrubbed shared copy. The shared copy is opt-in and off by default (migration 0034), and the privacy page must say exactly what it keeps.
  - **One exception, Teach (Jed, Dec 5):** on the post-game page, when the announcer taps "Teach it as …" on a name, the one spelling the mic wrote for that name is saved on that player (`roster_players.heard_as`) and nowhere else, so later games hear it. It's never offered or saved for a game word or a spelling that sounds like another player in the game (`lib/recap/teach.ts`). Nothing else from the log leaves the laptop, and the privacy page must say this.
- **A game's recap is player ids and counts** (migration 0052; Jed, Dec 5). At End game the laptop sends tiles shown and, for each player id, five whole numbers (said, opened by voice, opened by hand, held back, closed right away). Never a name, a jersey number, a transcript or a word the mic heard. It's the owner's own game data, read only by the owner's recap, and never copied into analytics or logs (rule 4). Storage is never touched on the voice path (rule 1): the counts are kept in memory and saved to the browser from a timer.
- **The recap email carries players' names to the owner, through Resend** (Jed, Dec 6: "the full recap, with names"). It goes only to the game's owner, at the address they signed in with, and the privacy page must say that names pass through Resend. No other email carries a player's name, and `email_sends` (0053) holds no address, name, subject or word of an email.
- **Schema changes are new numbered SQL files in `db/migrations/` only**, applied by `scripts/migrate.mjs` on deploy (`new-migration` skill).
  - Never edit an old migration or change a production schema by hand.
  - Keep `users` and `sessions`, and drop no old table until a week after launch, so `v1` still runs.
  - `app_events_name_check` is `NOT VALID` (0033): a migration that changes it adds it back `NOT VALID`, and a test keeps it equal to the app's event names.
  - There is no `0032`: never reuse the number.
- **Secrets live in Railway's variables and `.env.local`.** Never commit an env file and never read one, by any tool: `.env.example` is the only one that may be opened. Never ask anyone to paste a key into a session.
- **Live stats from the announcer's voice are gone for good.** Live stats will only ever come from an official feed.
- **Sign-in never says who has an account.** A known and an unknown address get the same answer, status and timing. Google accounts are found by Google's `sub`, never by email alone, and an email joins a Google identity to an existing account only when Google has verified that email. An account must have confirmed its email (a Google sign-in counts) before anything that spends money (`requireVerifiedUser()` in `lib/server/auth.ts`). Emailed links are stored as SHA-256 only and work once, and `/auth/verify` and `/reset-password` never move (links already sent point there). An email address never goes in a URL.
- **Production Standard.** Any change to auth, the database, API routes, rendering of user content, uploads, env vars or deploy/CI runs the `production-standard` skill, and Critical/High findings get fixed. Known gaps live in `docs/SECURITY-GAPS.md`.
- **Branches:** exactly `main`, `v1` and `testrun2`, plus short-lived work branches deleted once merged. `v1` is frozen. Work-branch pull requests go into `testrun2` only, as merge commits. The one pull request into `main` is the launch merge of `testrun2`, opened only when Jed says so.
- **Prettier never touches the engine** (`.prettierignore`): a reformatted engine file fails G1.
