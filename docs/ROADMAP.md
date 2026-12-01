# Current status and release work

Updated 2026-10-18. The product is the **block-run-8 Badger runner**. Card and WAIT & JUMP engines remain for regression tests; there is no product mode selector for them.

## Implemented locally

- Endless one-button runner, authored terrain, PANIC RUSH, TX delivery and capped streak bonuses. Roomier long trays now have two interior envelopes: 34 instead of 30 per twelve sections, with the same TX total and load goals.
- Per-play pickup shuffling: FAST/SLOW/BIG/SMALL = 3/3/1/1 per eight, at most two identical kinds in a row, two-stage effects for three active seconds from landing.
- English/Japanese UI, illustrated Badger lessons, eight pixel cities, gesture-unlocked title/game BGM, local bests, share images, X composer and creator Zap.
- All-time leaderboard UI, replay-verified scores, optional fixed 21-sat entry, display names, invoice idempotency, pending-payment recovery and append-only published records.
- Vercel Node API and PostgreSQL adapter/schema/migration. Local Vite uses SQLite and mock payments; `dev:lightning` uses a separate local DB and actual WoS invoices.
- Deferred score replay until the entry dialog opens, one public-board response with mode metadata, 15-minute anonymous leaderboard CDN caching, visible-dialog-only payment polling and a losslessly compressed/version-cached sprite. No gameplay or score-verification reduction. Details: [VERCEL_COSTS.md](VERCEL_COSTS.md).
- The hero's lesson link uses TX cyan. Safari's idle media output is muted/paused after the bounded final effect, including a wall-clock cutoff when its audio clock or ended callback stalls.
- Beginner lessons define TX/block/mempool before their diagrams. Full explanations, technical units, calculations, UTXOs and CPFP stay visible under normal headings, with fewer ornamental separators. The result page puts the last delivered block before HOW TO PLAY. The user confirmed that the post-fall buzz now stops in Safari.
- Pickup/delivery notices use the fixed status row above the course. Public leaderboard origin reads share the GET rate budget, and malformed receipt-relay frames are contained inside the asynchronous callback.

Free play never waits for an API, wallet or payment. A display name is not an account; same-name runs remain separate. There is no daily reset. The current board shows the top 50 and retains other published entries in the database.

## Verified so far

The latest full suite passed 323 tests across 30 files, TypeScript including NodeNext API resolution, the Vite production build and a plain transpiled Node API import. Checks cover deterministic replay, exact fees/points, two-stage effects, weighted pickup counts, long-course reachability, UI events, signed synthetic receipts, public-read admission and malformed relay messages. The two reported security findings have local regression coverage. A real **unpaid** 21-sat invoice was issued locally; a real paid publication has not been verified. [Detailed evidence](VERIFICATION.md).

## Remaining release checks

1. Resolve Vercel plan eligibility for paid 21-sat publication: Hobby permits non-commercial personal use and donations, while payment for listing should be treated as commercial. Use an eligible plan or obtain explicit Vercel confirmation. The public GitHub repository is [yutaro21jp/mempool-panic](https://github.com/yutaro21jp/mempool-panic). The game is hosted at [mempool-panic.vercel.app](https://mempool-panic.vercel.app), with 21-sat WoS entry enabled. Actual paid settlement remains unverified.
2. Neon Free is connected only to Production, sensitive server variables are configured, and both PostgreSQL migrations are applied. Preview/Development must use separate databases if enabled. Cloudflare/Workers/D1 are not used.
3. Verify deployed HTTPS free play, replay submission, all-time board and database persistence with payments initially disabled.
4. Verify one real 21-sat payment and exactly one published record, then cross-wallet payment, QR/copy/wallet actions, reload and late-receipt recovery before public payment use.
5. Complete current PC/phone visual, touch, sound and performance checks, plus human play feedback. Prior card-game screenshots and simulated players do not establish the current runner's usability or enjoyment.
6. Review the project-wide license choice and asset provenance before public distribution. Dependency notices do not supply a license for the whole project.

Public deployment and real payment are distinct checks; neither is established by a local build. See [deployment steps](VERCEL_DEPLOYMENT.md), [score/payment design](SCORE_POSTING.md) and [third-party notices](../THIRD_PARTY.md). No further paid content or account system is implemented.
