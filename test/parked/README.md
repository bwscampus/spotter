# Parked engine tests

These seven tests check the engine (`lib/matching/`, `lib/deepgram/`, `lib/audio/`) through parts of the old app that the clean slate removed: the game builder (`lib/game/buildGame.ts` and its helpers), the old game-setup and mic screens, and the old live board. They aren't run or type-checked (`vitest.config.mts`, `tsconfig.json` and `eslint.config.mjs` leave this folder out), because what they import is gone.

They are kept, not dropped (keep list, Dec 1). Each gets rewritten against the new build when the part it needs exists again. Then it moves back to `test/` and runs.

| Test | What it holds | Waits for |
|---|---|---|
| `spotFixes.test.ts` | Matching fixes found in real games | the new game builder |
| `stars.test.ts` | Star players and call rates | the new game builder |
| `suffixes.test.ts` | Jr./III and suffix-only surnames | the new game builder |
| `crossRosterLookAlikes.test.ts` | Names that sound alike across the two rosters | the new game builder |
| `heardAs.test.ts` | "Heard as" spellings reaching the matcher | the new roster editor and game snapshot |
| `scoringCue.test.ts` | Scoring calls and replayed cards: words after a name, the S key | a call to bring back scoring words after a name. Words before a name are back (Dec 3) and tested in `test/scoringWords.test.ts` |
| `micSource.test.ts` | Choosing the microphone | the new mic screen |

Everything they import is still in git at the tag `mvp-testrun2-final`. For example:

```bash
git show mvp-testrun2-final:lib/game/buildGame.ts
```

`cardPathIsolation.test.ts` and `isolation.test.ts` came back as one file, `test/cardPathIsolation.test.ts`, with the voice step (Dec 3).
