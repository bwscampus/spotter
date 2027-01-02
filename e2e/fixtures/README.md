# Practice-call recordings for the end-to-end tests

Playwright starts Chromium with a fake microphone that plays one of these files into the live screen (`playwright.config.ts`):

```
--use-fake-device-for-media-stream --use-fake-ui-for-media-stream --use-file-for-fake-audio-capture=<file>.wav%noloop
```

The file starts when the page opens the mic (Turn on mic) and plays once. What it says goes through the real Deepgram stream and the real matcher, and the test checks which cards go up.

## The rules for a recording

- **Made-up names only.** Every school and player in a recording, and on the roster it is read against, is invented. Never a real player, never a real roster: rosters name minors.
- **Never a person's voice.** The committed recordings are made by the Mac's own speech (`say`), not recorded from anyone.
- **Mono, 48 kHz, 16-bit WAV.** That is what Chrome's fake microphone plays and what the app captures.
- **Silence first.** Start with about three seconds of nothing, so the Deepgram socket is open before the first word.
- Every name the script says must be on the roster it is read against (`lib/practice/basketball.json` for the basketball calls; `practice-call.wav`'s old roster, `e2e/practice-roster.ts`, is at the tag `mvp-testrun2-final`), and every number it cues ("number fourteen") must belong to exactly one player across both teams.

## `practice-call.wav`

Made from `practice-call.txt` by `make-practice-call.sh`:

```bash
./e2e/fixtures/make-practice-call.sh
```

It reads the script with macOS's `say` (the Samantha voice; set `VOICE` to try another) and converts it with `afconvert -f WAVE -d LEI16@48000 -c 1`. `[[slnc 2500]]` in the script is 2.5 seconds of silence. After changing a script, regenerate the file; the voice test reads the names it should catch from the `.txt` itself.

macOS's licence limits some uses of its system voices. This recording is a test fixture only; don't use it in the demo video or anything published.

## `basketball-call.wav`

The 3-minute practice call of Kettle Creek at Ashford Glen (`docs/practice-script.md`), read against the practice teams in `lib/practice/basketball.json`. Made from `basketball-call.txt` at 200 words a minute, about a real announcer's pace (2:55):

```bash
RATE=200 ./e2e/fixtures/make-practice-call.sh basketball-call
```

`test/practiceData.test.ts` checks that the `.txt` and the doc say the same lines and that every name and number cue is on a roster.

## `crowd-call.wav` and `silences-call.wav`

The same call, made by Claude Code on Dec 3 with the same voice and rate (Jed chose not to record himself; the originals and their notes are in `~/Desktop/practice-calls` on his Mac, where `clean.wav` is byte for byte `basketball-call.wav`):

- **`crowd-call.wav` (2:55):** the call over gym noise, about 10 dB under the announcer: a murmur of reversed voices (no real words), room noise and 8 cheers.
- **`silences-call.wav` (5:53):** the call with two 90-second gaps of quiet mic hiss, after the lineups (from 0:42) and after the opening minutes (from 3:08). Longer than the live screen's 75-second "Not hearing anything" wait.

They are computer-voice stand-ins: how the board hears a real announcer in a real gym waits for a live practice game.

## `stats-call.wav`

A 1:27 call of stats, storylines and traps, for what goes gray when it's said (Jed, Jan 1), made the same way from `stats-call.txt`, against the same practice teams:

```bash
RATE=200 ./e2e/fixtures/make-practice-call.sh stats-call
```

`e2e/grayCall.ts` lists the lines that should gray something, and what. Every other line is a trap (tonight's points, scores, a shot clock, a jersey number, vague praise). After changing the script, change that list too.

## The voice test (`e2e/voice.spec.ts`)

Each recording is its own Playwright project (`voice-clean`, `voice-crowd`, `voice-silences`, `voice-stats`), because Chromium takes one fake-mic file per launch. Each one signs in, seeds the practice teams, starts the game on the built-in board (every player on it), turns on the mic and waits the recording's length. A MutationObserver records every tile that opens and closes, brief ones too, and `e2e/practiceCall.ts` lines them up with the 60 names the script says:

- **Caught:** a name whose tile opened for it, or was already open.
- **Wrong:** a tile for a player who wasn't said at that point. When the tiles and the names line up equally well in several ways, the one with the fewest wrong tiles counts (Jan 1).

It prints `[voice] clean: caught N of 60 names, N wrong tiles` and writes `test-results/voice-<recording>.json`. Jed's rules (Dec 3): **any wrong tile fails**; names caught fails only if it drops more than 3 below the first run's count in `voice-baseline.json`. Change a baseline only on purpose, and say why in the PR. What goes gray is lined up with what the call says too: **any wrong gray fails**, on every recording, and the stats call must gray at least 85% of its lines. The silences run also checks that "Not hearing anything" shows in each gap and goes when the call comes back; the other two check it never shows.

## Adding another recording

1. Write the script with made-up names, and add the players to a roster in `e2e/`.
2. Make the WAV the same way, or with any other synthetic voice, converted to mono 48 kHz 16-bit (`afconvert -f WAVE -d LEI16@48000 -c 1 in.aiff out.wav`, or `ffmpeg -i in.m4a -ac 1 -ar 48000 -sample_fmt s16 out.wav`).
3. Point the spec at it. Chromium takes one fake-mic file per launch, so a second recording needs its own Playwright project (`launchOptions.args`) in `playwright.config.ts`.

## Running

```bash
npm run test:e2e
```

It needs `DEEPGRAM_API_KEY` (read from `.env.local`) and `DATABASE_URL` pointing at a migrated database (CLAUDE.md, "Local database"). Without either, the voice test skips and says what is missing. The recordings play in real time, so the voice projects take about 6 minutes on CI (4 workers) and about 12 one after another on a laptop. To run one:

```bash
npx playwright test --project voice-crowd
```
