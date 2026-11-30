# Spotter

StatCast (working name: Boothwise) puts a high school player's card on screen the moment the announcer says their surname or a cued jersey number. It listens through Deepgram, matches against two saved rosters, and reads rosters and season stats from whatever file the announcer has (PDF, screenshot, pasted text, CSV or Excel) with Claude.

The next version is being built on `testrun2`. Its product spec is [`docs/SPEC.md`](docs/SPEC.md), and approved screen designs go in [`docs/DESIGN.md`](docs/DESIGN.md). The architecture is [`docs/technical-design.md`](docs/technical-design.md); [`docs/LEGACY_NOTES.md`](docs/LEGACY_NOTES.md) is how today's code got the way it is.

## Run it locally

Requires Node 22 and a local Postgres (from `security/db-auth` on).

```bash
cp .env.example .env.local   # fill in values; never commit it
npm install
npm run dev
```

## Checks

```bash
npm run check      # typecheck, lint, tests
npm run build
npm run test:db    # the database tests, against a local or dev Postgres (CLAUDE.md)
npm run test:e2e   # Playwright: Chromium with a fake microphone (e2e/fixtures/README.md)
```

CI runs the first two on every push to `main` or `testrun2` and on every pull request, plus `npm audit`, a database job (migrations, the app role check, and the ownership tests on Postgres 18), and an optional e2e job, which runs only when the repository has a `DEEPGRAM_API_KEY` secret.

## Branches and deploys

The repository has exactly three long-lived branches:

- `main`: what announcers use today. Railway's production environment deploys it once CI passes.
- `v1`: a frozen copy of `main` as of Nov 29, 2026, so the old app can always be rebuilt. It never changes.
- `testrun2`: where the next version is built. Railway's `testrun2` environment deploys it. At launch, `testrun2` merges into `main`.

Work happens on a short-lived branch cut from `testrun2`, and reaches it through a pull request into `testrun2` (a merge commit, never a squash). The branch is deleted once merged. There is no staging environment; CI and a local run are the test.

Railway's setup is code in `.railway/railway.ts`. With the project linked (`railway link -p spotter -w BCIL -e production`), `railway config plan` previews a change and `railway config apply` makes it.

Backups, restore and rollback steps arrive with `ops/launch`.

## License

Spotter is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md).
Copyright 2026 The Spotter founders.

- **Noncommercial use is free.** Personal study, learning, hobby projects, schools, and nonprofits may
  use, copy, modify, and share the code, as long as they include the license and its `Required Notice:` line.
- **Commercial use is reserved to the founders,** who keep all rights to the code and the product. To ask
  about commercial use, open an issue on this repository.
- Third-party libraries and assets keep their own licenses.
