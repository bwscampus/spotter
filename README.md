# Spotter

StatCast (working name: Boothwise) puts a high school player's card on screen the moment the announcer says their surname or a cued jersey number. It listens through Deepgram and matches what it hears against two saved rosters, in the browser, as the words arrive.

The next version is being rebuilt from a clean slate on `testrun2` (Dec 1, 2026). What's there today is the voice engine (`lib/matching/`, `lib/deepgram/`, `lib/audio/`), its tests, every database migration, and a fresh Next.js 16 app around them. The product spec is [`docs/SPEC.md`](docs/SPEC.md), the approved designs are in `design/canvas/project/` with [`docs/DESIGN_HANDOFF.md`](docs/DESIGN_HANDOFF.md), and [`docs/BUILD_PROGRESS.md`](docs/BUILD_PROGRESS.md) says where the build is. The app as it was before the clean slate is at the tag `mvp-testrun2-final`.

## Run it locally

Requires Node 22 and a Postgres (CLAUDE.md, "Local database").

```bash
cp .env.example .env.local   # fill in values; never commit it
npm install
npm run db:migrate
npm run dev
```

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | The dev server on port 3000 |
| `npm run build` | The production build (Railway runs this) |
| `npm start` | Applies migrations, then serves the build (Railway runs this) |
| `npm run check` | Route types, TypeScript and ESLint |
| `npm test` | Vitest: the engine's tests |
| `npm run test:db` | Vitest against a real Postgres (`test/db/`) |
| `npm run test:e2e` | Playwright: Chromium with a fake microphone (`e2e/`) |
| `npm run db:migrate` | Applies `db/migrations/*.sql` in order with `scripts/migrate.mjs` |
| `npm run format` | Prettier, 160 columns; never touches the engine |

CI is one job, `ci` (`.github/workflows/ci.yml`), on every pull request and every push to `testrun2` or `main`. It runs `npm ci`, the shipped-package audit, `check`, `test`, migrations twice with the app role check, then `test:db` on a Postgres 18 service, `build`, and `test:e2e` with Playwright's Chromium. The `main` ruleset and Railway's deploys wait for it.

## Branches and deploys

The repository has exactly three long-lived branches:

- `main`: what announcers use today. Railway's production environment deploys it once CI passes.
- `v1`: a frozen copy of `main` as of Nov 29, 2026, so the old app can always be rebuilt. It never changes.
- `testrun2`: where the next version is built. Railway's `testrun2` environment deploys it. At launch, `testrun2` merges into `main`.

Work happens on a short-lived branch cut from `testrun2`, and reaches it through a pull request into `testrun2` (a merge commit, never a squash). The branch is deleted once merged. There is no staging environment; CI and a local run are the test.

Railway's setup is code in `.railway/railway.ts`. With the project linked (`railway link -p spotter -w BCIL -e production`), `railway config plan` previews a change and `railway config apply` makes it.

## License

Spotter is source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md).
Copyright 2026 The Spotter founders.

- **Noncommercial use is free.** Personal study, learning, hobby projects, schools, and nonprofits may
  use, copy, modify, and share the code, as long as they include the license and its `Required Notice:` line.
- **Commercial use is reserved to the founders,** who keep all rights to the code and the product. To ask
  about commercial use, open an issue on this repository.
- Third-party libraries and assets keep their own licenses.
