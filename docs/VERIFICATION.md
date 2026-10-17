# Current verification record

Updated 2026-10-17. Current game: **block-run-8 Badger courier**. This file records the current source checks; superseded prototype logs have been removed. Game rules are in [COURIER_RUN.md](COURIER_RUN.md), payment design in [SCORE_POSTING.md](SCORE_POSTING.md).

## Automated checks

| Check | Latest result |
| --- | --- |
| Full suite, `npm test` | **311 tests / 30 files passed** |
| TypeScript, `tsc --noEmit` | Passed |
| Production frontend, `npm run build` | Passed, 121 modules |
| Vercel Node API, esbuild bundle and `node --check` | Passed |
| Security-fix focused tests | **40 tests / 5 files passed** |
| Pre-fix reproductions | Seven regression cases failed as expected before the fixes; the same cases pass afterward |

The security-fix checks ran in an isolated source copy without private environment files or local databases. The five changed implementation/test files were confirmed byte-identical to the working folder. Local source checks do not establish deployed Vercel behaviour or a real settled payment.

## Game rules and controls

- Deterministic replay, exact integer fees (`vB × sat/vB`), delivered-TX points, capped full-delivery streak bonuses and unique scoring.
- Weighted per-play effects, two-stage strength, activation/expiry on landing, fixed terrain and compatibility with saved block-run-5/6/7 records.
- Flight/reachability checks across the 5,544-platform repeating post-ramp terrain period, nine active effect states, four envelope shapes and rush blends. Connected seeded traversals and full-pickup paths are checked separately. These establish available valid inputs, not success after arbitrary timing or every possible seed.
- Missed envelopes remain visible until their whole sprite leaves the screen; collected envelopes disappear.
- Keyboard/touch handlers, held-key and second-touch suppression, pause/resume, storage denial, language, reload routes and returning from lessons.
- Pickup, delivery and rush notifications use the fixed row above the course, preserving the play dimensions and leaving platforms/gaps unobscured.
- Beginner lessons and diagrams, visible explanations/units/examples, selected-tab visibility, common footer links and receipt-before-instructions ordering.

Canvas and audio are substituted in DOM tests; those tests are not screenshots or human play feedback.

## Payment, ownership and permanent records

SQLite and PGlite tests cover owned runs/invoices, replay-derived scores, immutable run rules/seed/logs, concurrent invoice creation, fixed 21-sat pricing, signed provider receipts, exact invoice/request matching, expiry and late-receipt recovery, atomic publication, duplicate prevention and append-only entries. Same-name runs remain separate; the board does not reset at midnight.

A real **unpaid** 21-sat WoS invoice was previously issued locally with a matching request commitment and future expiry. Its status remained pending; mock settlement was unavailable in that real-invoice mode. **No funds were sent, and real paid publication remains unverified.**

Creator Zap is separate from score publication. Synthetic tests cover signed profiles/requests/receipts, invoice validation, recoverable errors and dialog lifecycle; no real creator donation was paid during verification.

## Security findings and fixes

A source-based Standard scan identified two reportable issues. Both were fixed after user approval:

1. Public leaderboard reads could bypass the GET budget; arbitrary Authorization also prevented caching. All origin leaderboard reads now share the existing IP/minute/GET budget. Over-budget reads return an uncached 429 before entries SQL or a maintenance lease. Tests cover anonymous/arbitrary/empty/valid headers, token rotation, fresh and duplicate-query forms, Vercel rewrites, different IPs and next-minute recovery. Anonymous caching and fresh authentication remain intact. Rate accounting itself still performs database work.
2. A configured receipt relay could send JSON null and cause an exception outside the Node request boundary. Array/envelope validation and a callback-local exception boundary now contain malformed data. Tests drive the real Node adapter through an asynchronous mock WebSocket/EventEmitter, covering primitives, object-shaped messages, malformed arrays, other subscriptions, normal receipts, mixed relay failures, timeout/partial results and byte/event caps.

An independent pre-patch investigation and one fresh candidate review found no concrete surviving bypass or regression. The original sealed scan and separate fix report/evidence remain in Codex's local artifact storage; they are not public-repository files. Vendor implementation and ignored private state were outside full source review. This is not a guarantee that no other vulnerability exists.

## Audio and browser evidence

The user confirmed that Safari sound works and that the repeated sound after falling stops; Chrome was reported working. Automated tests cover stalled audio clocks, late promises, visibility changes, sound toggles and idle-output cutoff.

Current browser automation remains unavailable in this environment: Computer Use could not connect, and Playwright's Chrome process exited during startup. Fresh PC/mobile screenshots, phone touch/audio, long tab-return sessions, real browser payment actions and human enjoyment remain separate checks. Historical card-game screenshots are not evidence for the current runner.

## Public-repository contents

Publication includes authored source, tests, schema migrations, build configuration, placeholder `.env.example`, generated game/share artwork, fonts and license notices, and current documentation.

Excluded: `.local/`, SQLite/database files and journals, real environment files, browser storage, personal play scores, diagnostic logs, `output/`, browser artifacts, `node_modules/`, generated `dist/`, and deployment metadata. Migrations create schema without importing local scores. Social cards are generated from game artwork rather than a player's result.

The public-repository snapshot must be checked for secrets, unwanted data, broken local documentation links and license-notice consistency before committing. GitHub commit/push and Vercel deployment require separate readback; neither is inferred from passing local tests.

## Still required before enabling public payments

- Configure the intended Vercel project, PostgreSQL, environment variables and migrations.
- Verify deployed HTTPS free play, replay, persistent records, cache headers, cron/background recovery and the exact receiving account.
- Verify one real 21-sat payment produces exactly one permanent entry, then reload/late-receipt recovery and two-wallet QR/copy/wallet actions.
- Complete PC/phone visual, touch, sound and human play checks.

See [VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md) and [VERCEL_COSTS.md](VERCEL_COSTS.md) for deployment and hosting-plan boundaries.
