# Current verification record

Updated 2026-10-18. Current game: **block-run-8 Badger courier**. This file records the current source checks; superseded prototype logs have been removed. Game rules are in [COURIER_RUN.md](COURIER_RUN.md), payment design in [SCORE_POSTING.md](SCORE_POSTING.md).

## Automated checks

| Check | Latest result |
| --- | --- |
| Full suite, `npm test` | **323 tests / 30 files passed** |
| TypeScript, frontend + NodeNext API graph | Passed |
| Production frontend, `npm run build` | Passed, 122 modules |
| Plain transpiled Node.js API import | Passed, expected 503 with database unset |
| Security-fix focused tests | **40 tests / 5 files passed** |
| Pre-fix reproductions | Seven regression cases failed as expected before the fixes; the same cases pass afterward |

The security-fix checks ran in an isolated source copy without private environment files or local databases. The five changed implementation/test files were confirmed byte-identical to the working folder. Local source checks do not establish deployed Vercel behaviour or a real settled payment.

## 2026-10-18 resource and publication checks

- Node.js is bounded to `24.x`; esbuild install-script approvals are pinned to the two reviewed versions. A clean npm 11.21 installation recognized both approvals; its remaining macOS-only notice was the optional fsevents package, which is absent on Vercel Linux.
- The full suite and production build passed on Node.js 24.2.0. New checks cover concurrent rate admissions in SQLite/PostgreSQL, overlapping read coalescing, retry after failure, public versus paid fresh board selection, and a late public response not replacing the paid fresh board.
- The relocated button font, glyph manifest and creator avatar are byte-identical to their previous files. Production emits the font/avatar under content-hashed `/assets/` URLs. Game artwork, physics and audio data are unchanged.
- Publication files and the initial Git history were checked for credential patterns, database URLs, private keys, local databases, personal paths and image metadata. The detected database URI is the `.env.example` placeholder; the URL containing a password is an intentional rejection fixture at `example.com`. No actual secret or local score database was identified. This publication check is distinct from the source security audit and is not a guarantee against every possible secret format.
- The original operator memo stays outside the repository. The Japanese setup guide contains placeholders and public instructions only. Private environment files, local databases and `.local/` remain ignored.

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

### Additional 2026-10-18 resource findings

A new repository-wide Standard scan reported two medium resource issues, independently reproduced against an isolated empty SQLite fixture. Unsupported custom HTTP methods produced five persistent rate rows; a started/unverified record remained after 72 hours. The fixes now reject unsupported methods before DB accounting and reclaim only unverified starts older than 48 hours with no invoice or leaderboard link. The extra day protects the 24-hour verification window. SQLite and PostgreSQL use a new partial index; the original PostgreSQL migration checksum is unchanged.

The same isolated trigger after the fix returned five 405 responses, zero custom-method rate rows and zero expired started rows, while a legitimate start still returned 200. Focused tests preserve verified drafts, current/boundary runs, legacy invoice links and permanent paid records, cap each cleanup batch at 512 and cover provider-disabled cleanup. A fresh candidate reviewer identified a slow-delete/concurrent-start timing gap; its reproduction failed before the correction and passed after in-flight cleanup was serialized and its cooldown rechecked. The final focused API suite passed 36 tests in two files; the full suite passed 323 in 30 files. The sealed scan and separate fix evidence are private local artifacts.

### Deployed Vercel and Neon checks

A deployment using Production settings was tested before changing the public domain. Neon Free is connected only to Production with sensitive server variables; Auth/Realtime and paid score registration were not enabled. The empty database received both checksum-tracked PostgreSQL migrations. Readback confirmed six public tables including the migration ledger, two migrations, the expiry index and enabled append-only leaderboard trigger. Existing local scores/databases were not uploaded.

An actual deployed failure exposed extensionless ESM imports (`ERR_MODULE_NOT_FOUND`) in the existing API. Relative imports in the server dependency graph now have `.js` extensions, and `tsconfig.api.json` checks NodeNext resolution during builds. Plain transpiled Node.js loading and a second staged deployment both passed.

Staged HTTPS checks passed: public challenge/board 200; board cache MISS→HIT; owned run creation and exact replay verification 200; repeated finish idempotent; another owner's access 404; anonymous fresh board 401; unrelated Origin 403; unsupported method 405; owned fresh responses no-store/BYPASS; invoice creation 503 while disabled; mock settlement 404; unauthenticated cron 401 and authenticated cron 200. One synthetic unpublished run was verified in the new database; no invoice, payment or leaderboard entry was created.

Neon requires SSL/TLS at its connection proxy ([security overview](https://neon.com/docs/security/security-overview)); this server does not disable certificate validation. PostgreSQL's internal `ssl` setting alone does not measure the client-to-proxy TLS connection. Database credentials were not revealed or copied into the repository. Local npm audit returned zero known vulnerabilities. This does not establish paid WebSocket settlement or production behaviour under sustained load.

## Audio and browser evidence

The user confirmed that Safari sound works and that the repeated sound after falling stops; Chrome was reported working. Automated tests cover stalled audio clocks, late promises, visibility changes, sound toggles and idle-output cutoff.

Safari verified the current staged deployment in Japanese: free play reached game over, the result dialog completed replay verification and showed the disabled-payment notice, and the public board displayed its empty-state response. Font and artwork rendered in the current result view. Phone touch/audio, long tab-return sessions, real browser payment actions and human enjoyment remain separate checks. Historical card-game screenshots are not evidence for the current runner.

## Public-repository contents

Publication includes authored source, tests, schema migrations, build configuration, placeholder `.env.example`, generated game/share artwork, fonts and license notices, and current documentation.

Excluded: `.local/`, SQLite/database files and journals, real environment files, browser storage, personal play scores, diagnostic logs, `output/`, browser artifacts, `node_modules/`, generated `dist/`, and deployment metadata. Migrations create schema without importing local scores. Social cards are generated from game artwork rather than a player's result.

The public-repository snapshot must be checked for secrets, unwanted data, broken local documentation links and license-notice consistency before committing. GitHub commit/push and Vercel deployment require separate readback; neither is inferred from passing local tests.

## Remaining paid-release checks

- Resolve Vercel plan eligibility and verify the exact receiving account before enabling paid entries.
- Observe representative production CPU/memory/database usage; the deployed API and database checks above do not simulate sustained traffic.
- Verify one real 21-sat payment produces exactly one permanent entry, then reload/late-receipt recovery and two-wallet QR/copy/wallet actions.
- Complete PC/phone visual, touch, sound and human play checks.

See [VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md) and [VERCEL_COSTS.md](VERCEL_COSTS.md) for deployment and hosting-plan boundaries.

## WoS activation and payment-control polish

After the disabled-mode checks above, Production was configured with the public receiving address and `PAYMENT_MODE=wos`. A staged deployment returned `paymentMode=wos`; Safari created a real unpaid mainnet invoice, showed its QR and pending state. Decoding the invoice confirmed exactly 21 sats and future expiry. No funds were sent and no paid entry was fabricated. Real settled publication remains unverified; enabling this mode does not establish Vercel plan eligibility.

Payment controls now use the existing raised orange wallet action and a single utility row for copying/checking, with matching pixel icons. Native focus, clipboard feedback, expired-invoice checking and visible-dialog polling remain available. The relevant UI/client suites passed 40 tests, and the build passed. Desktop 1280px, mobile 390px and minimum 320px visual fixtures were inspected in Japanese/English, including keyboard focus. Fixtures/screenshots contain an unpayable example and stay outside the public repository.
