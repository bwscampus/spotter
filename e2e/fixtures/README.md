# Practice-call recordings for the end-to-end tests

Playwright starts Chromium with a fake microphone that plays one of these files into the live screen (`playwright.config.ts`):

```
--use-fake-device-for-media-stream --use-fake-ui-for-media-stream --use-file-for-fake-audio-capture=<file>.wav%noloop
```

The file starts when the page opens the mic (Start listening) and plays once. What it says goes through the real Deepgram stream and the real matcher, and the test checks which cards go up.

## The rules for a recording

- **Made-up names only.** Every school and player in a recording, and on the roster it is read against, is invented. Never a real player, never a real roster: rosters name minors.
- **Never a person's voice.** The committed recordings are made by the Mac's own speech (`say`), not recorded from anyone.
- **Mono, 48 kHz, 16-bit WAV.** That is what Chrome's fake microphone plays and what the app captures.
- **Silence first.** Start with about three seconds of nothing, so the Deepgram socket is open before the first word.
- Every name the script says must be on the practice roster (`e2e/practice-roster.ts`, which the clean slate removed; it comes back with the new board, and the old one is at the tag `mvp-testrun2-final`), and every number it cues ("number fourteen") must belong to exactly one player across both teams.

## `practice-call.wav`

Made from `practice-call.txt` by `make-practice-call.sh`:

```bash
./e2e/fixtures/make-practice-call.sh
```

It reads the script with macOS's `say` (the Samantha voice; set `VOICE` to try another) and converts it with `afconvert -f WAVE -d LEI16@48000 -c 1`. `[[slnc 2500]]` in the script is 2.5 seconds of silence. After changing the script, regenerate the file and update `EXPECTED` in `e2e/practice-roster.ts` to the cards it should put up.

macOS's licence limits some uses of its system voices. This recording is a test fixture only; don't use it in the demo video or anything published.

## `basketball-call.wav`

The 3-minute practice call of Kettle Creek at Ashford Glen (`docs/practice-script.md`), read against the practice teams in `lib/practice/basketball.json`. Made from `basketball-call.txt` at 200 words a minute, about a real announcer's pace (2:55):

```bash
RATE=200 ./e2e/fixtures/make-practice-call.sh basketball-call
```

`test/practiceData.test.ts` checks that the `.txt` and the doc say the same lines and that every name and number cue is on a roster. Nothing plays it yet: it gets its own Playwright project when the live board exists.

## Adding another recording

1. Write the script with made-up names, and add the players to a roster in `e2e/`.
2. Make the WAV the same way, or with any other synthetic voice, converted to mono 48 kHz 16-bit (`afconvert -f WAVE -d LEI16@48000 -c 1 in.aiff out.wav`, or `ffmpeg -i in.m4a -ac 1 -ar 48000 -sample_fmt s16 out.wav`).
3. Point the spec at it. Chromium takes one fake-mic file per launch, so a second recording needs its own Playwright project (`launchOptions.args`) in `playwright.config.ts`.

## Running

```bash
npm run test:e2e
```

It needs `DEEPGRAM_API_KEY` (read from `.env.local`) and `DATABASE_URL` pointing at a migrated database (CLAUDE.md, "Local database"). Without either, or without the recording, the test skips and says what is missing. Each run makes one short Deepgram stream and a keyterm check.
