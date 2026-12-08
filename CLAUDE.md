@AGENTS.md

# StatCast (working name: Boothwise)

StatCast is an announcer's spotting board on screen: rosters, stats and storylines go in before the game, and a player's tile opens the moment the announcer says the name. It's a website used in a normal Chrome or Edge tab on a laptop, rebuilt from a clean slate on `testrun2` for a mid-December 2026 launch.

## Where things live

- **`docs/SPEC.md`**: what the product does and how it looks. It always wins (Jed: "Listen to spec always"), but tell Jed about every disagreement you find with older material or code. Its images are in `docs/reference/`; photos of real boards stay on Jed's Mac (`docs/reference/boards/README.md`).
- **`docs/TECH_RULES.md`**: the non-negotiable technical rules. A change that breaks one doesn't merge. If a spec line would break one, ask Jed first.
- **`docs/DECISIONS.md`**: the dated log of technical decisions, one line each with the reason.
- **`docs/BUILD_PROGRESS.md`**: where the build is and Jed's product answers. Update it in every PR.
- **`/dev/styleguide`**: every design token and component (`components/ds/`). Build screens only from these.
- **`docs/DEV_NOTES.md`**: the app's setup, the design system, the local and testrun2 databases, Claude Code's hooks, and traps this project already fell into. Read it before you start.
- **Older material:** the Scorebook designs (`design/canvas/project/`, `docs/DESIGN_HANDOFF.md`) apply only where the spec is silent. `docs/LEGACY_NOTES.md` is history. The old `testrun2` is the tag `mvp-testrun2-final`.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Dev server on port 3000 (the Browser pane starts it from `.claude/launch.json`) |
| `npm run check` | Route types, TypeScript and ESLint |
| `npm test` | Vitest unit tests |
| `npm run test:db` | Vitest against a real Postgres (`docs/DEV_NOTES.md`, Local database) |
| `npm run build` | Production build (Railway runs it) |
| `npm run test:e2e` | Playwright, Chromium with a fake microphone |
| `npm run db:migrate` | Applies `db/migrations/*.sql` |
| `npm run db:seed-practice -- --email <you>` | Loads the made-up practice teams and their game into an account (`lib/practice/`) |
| `npm run format` | Prettier over the repo |

## The routine for every task Jed gives you

1. **Branch:** `feat/<short-name>` off `testrun2`, or `fix/<short-name>` for a bug.
2. **Questions, then a plan.**
   - Ask Jed every product question at once, as multiple choice where possible. Never guess how anything looks or behaves.
   - Decide technical questions yourself with the simplest industry-standard option, and log each one in `docs/DECISIONS.md`.
   - Show a plan and wait for his OK.
3. **Mockup first:** for any screen, build it with fake data first. Show screenshots from the Browser pane at 1280x800 and 1440x900, and wait for his OK.
4. **Build and test:** wire real data, write tests, run `check`, `test`, `test:db`, `build` and `test:e2e`, and fix every failure.
5. **PR into `testrun2`:** say what changed, how it was tested, the screenshots, and any new decisions (`.github/pull_request_template.md`). Then turn on Auto-fix for it right away (Jed, Dec 1: always on for this build), so CI failures, conflicts and review comments wake you.
6. **Review:** run `/code-review` and the `spec-reviewer` subagent, fix the real problems, then tell Jed it's ready to merge.
7. **Never push straight to `testrun2` or `main`.**

## Also

- Use the `frontend-design` skill for all UI.
- Use Context7 for library docs. For Next.js, also read `node_modules/next/dist/docs/` (AGENTS.md).
- **Bugs:** reproduce first, add a test that would have caught it, then fix.
- **testrun2 logs:** use the Railway MCP. Never production. Changing testrun2's data waits for Jed's YES (`docs/DEV_NOTES.md`).
- **Hooks:** Prettier runs on every file you edit, `npm run check` runs before you finish a turn, and edits to the engine folders are refused.
- Never read an env file: `.env.example` is the only one you may open.
- **Verify before claiming.** A feature isn't done because it typechecks. Run it, look at it, and say plainly what you didn't verify.
