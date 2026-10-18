# MEMPOOL PANIC

**Beat the rush.** Help Badger collect waiting transactions and deliver them to a Bitcoin block. A free, one-button browser runner from 21 SATS ARCADE.

English is the default; Japanese is available from the header.

[日本語](README.ja.md) · [Documentation](docs/README.md) · [Current rules](docs/COURIER_RUN.md) · [Third-party notices](THIRD_PARTY.md)

![MEMPOOL PANIC — Badger running across waiting trays and Bitcoin blocks](public/og/mempool-panic.png)

## Play

**Tap anywhere in the play area to jump. On a PC, press Space or ↑; W also works.** Badger runs automatically. Cross the gaps, collect blue TX envelopes and reach the orange block. A fall ends the run; retry is free and immediate. There is no time limit.

- Delivering a TX earns **1 point**. Picking it up alone earns nothing.
- Deliver every TX in a section for a streak bonus: **+1, +2, +3, +4, then +5** per full delivery. Missing a TX resets the streak.
- The terrain stays fixed. Pickup effects shuffle each play; the same kind never appears more than twice in a row.
- PANIC RUSH brings more TXs and a gradual speed increase. Roomier long waiting trays now split their existing TX load between two envelopes, adding another jump opportunity. Across the repeating twelve sections, there are 34 envelopes instead of 30 (about 13% more); terrain, total TXs and scoring stay the same.

Collected envelopes disappear; missed envelopes keep scrolling until they leave the screen. A visible missed envelope cannot be collected or counted again.

Each eight-envelope group contains the following effects. An envelope can carry multiple TXs, but applies one effect.

| Blue envelope | Per 8 | First effect | Second matching pickup |
| --- | ---: | --- | --- |
| » FAST | 3 | ×1.2 speed | ×1.4 speed |
| « SLOW | 3 | ×0.8 speed | ×0.6 speed |
| Large + | 1 | ×1.3 body | ×1.6 body |
| Small − | 1 | ×0.8 body | ×0.6 body |

Effects activate on landing and last three active seconds. Collect the same kind before expiry to reach level 2; a different kind replaces it. The fixed badge shows ×2 at level 2. Jump height and reach stay approximately constant. Body size changes collection reach while keeping floor support unchanged.

Badger explains the controls and scoring below the title and ready/result screens. Game over also links to the lessons; returning preserves the finished result and its ranking-entry flow. **HOW TXs & MEMPOOLS WORK ↗** opens six illustrated lessons about mempools, transactions, confirmations, fees, block space, timing and dependencies. Each introduces terms before using them and keeps full explanations, units and worked examples visible under ordinary headings. The result page shows the last delivered block before HOW TO PLAY. Game points and the courier's speed/body effects are arcade rules, not bitcoin rewards or mining mechanics.

The title and game share eight pixel-art night scenes: Tokyo, New York, Bangkok, Paris, Cairo, London, Rio and Sydney. A strict new personal best is celebrated; results also offer an X share composer and an optional creator Zap.

## Run locally

Requires **Node 20.19+ or 22.12+**, npm, and the system **sqlite3** command for the local score API.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. `/` is the title, `/?play=1` is the runner, and `/#leaderboard` is the board. Refresh keeps the page or lesson, but restarts a live game at its ready screen.

Language, sound and the personal best are saved in this browser. Current rules are `block-run-8`; block-run-5/6/7 bests carry forward without deleting the earlier records. Storage denial does not prevent play. Hidden tabs or window blur pause the game; resuming requires a button.

**Audio starts after a click, tap or key press.** The title has its own BGM. If PLAY is the first interaction, the title immediately gives way to the game. SOUND ON/OFF controls BGM and effects together. BGM stops during reading, leaderboards, pause and results.

Leaving a tab explicitly suspends audio; returning retries it, while gameplay still waits for explicit resume. OFF releases the old engine and ON creates a fresh one with a short confirmation chime. Safari sends synthesized sound through a media element to avoid a silent Web Audio output after tab inactivity; Chrome keeps its direct output. The user confirmed sound in Safari after this fix and reported no issue in Chrome. The post-fall effect now has a wall-clock cutoff and pauses/mutes idle output; the user also confirmed that the repeated post-fall buzz now stops. Long background interruptions and phone audio checks remain outstanding.

## Leaderboard and Lightning

Playing, retrying and saving a local best are free. Listing a run on the all-time leaderboard costs **21 sats** and is optional.

1. Finish a run. Its result is kept locally; unposted runs do not trigger server replay or a leaderboard fetch.
2. Choose **ADD TO LEADERBOARD**. The server replays the inputs with the seed and rules saved at start, and computes the score itself. Then enter a display name and explicitly request a 21-sat invoice.
3. Pay with a Lightning wallet. Only a server-verified payment receipt publishes the entry.
4. View the board from the result dialog or title. Pending score invoices can be recovered after a reload in the same browser.

The receiving address is `yutaro@walletofsatoshi.com`. No wallet secret or receiving-wallet API key is required by this adapter. A display name is **not an account**: the same name can appear on multiple runs, and a later run does not overwrite an earlier one. Browser-held credentials protect access to that browser's runs/invoices. Published names and scores cannot be updated or deleted through the application. Rankings change as new scores arrive; there is no daily reset. The page shows the top 50 while other published records stay in the database.

| Mode | Payment | Storage |
| --- | --- | --- |
| `npm run dev` | Simulated; no real payment | `.local/arcade.sqlite` |
| `npm run dev:lightning` | Real WoS invoices at `http://127.0.0.1:5191` | Separate `.local/lightning.sqlite`; local board only |
| Vercel production | Real 21-sat WoS invoices | Production-only Neon PostgreSQL |

The creator Zap is a separate donation; it does not list a score. The score-posting outbox survives reload; an open donation invoice is retained only during the current page session. New score verification must begin within 24 hours of starting the run. Unverified starts older than 48 hours are reclaimed in bounded batches; verified drafts and all invoice/leaderboard-linked runs are retained. Pending-payment polling runs only while its dialog and tab are visible; reopening checks immediately.

**The game is hosted at [mempool-panic.vercel.app](https://mempool-panic.vercel.app).** Vercel serves the static game and Node API; a Neon Free database is connected only to Production, with schema migrations applied. Paid leaderboard entry is enabled with WoS. A real unpaid 21-sat invoice, QR display and pending status have been checked on Vercel; real paid publication remains unverified. Cloudflare is not required. See [score/payment details](docs/SCORE_POSTING.md) and [deployment steps](docs/VERCEL_DEPLOYMENT.md).

Vercel Hobby is for non-commercial personal use. Its official guidelines exempt donations, but exchanging 21 sats for leaderboard publication should be treated as commercial use requiring a suitable plan or explicit confirmation from Vercel. No plan or pricing was changed. Static delivery, short public-board CDN caching, deferred replay and visible-dialog-only polling reduce server work without changing gameplay. See [plan eligibility and resource use](docs/VERCEL_COSTS.md).

## Development and verification

```sh
npm test
npm run build
npm run preview
npm run social:generate
```

`preview` serves the static build, without the score API. Social generation creates the 1200×630 OGP and 1080×1080 square images from the game artwork. Set `SITE_URL` when using a custom public domain; the Vercel project production URL is used by default.

The latest full suite on 2026-10-18 passed **323 tests across 30 files**, TypeScript, the production build and a plain Node.js API import. The build also checks the API dependency graph using NodeNext module resolution, guarding against missing ESM file extensions. Checks include leaderboard admission, malformed relay frames, unsupported methods and concurrent expired-start cleanup. Browser screenshots, phone touch/audio checks, human enjoyment and a real paid leaderboard entry remain separate checks. [Verification record](docs/VERIFICATION.md).

The game uses TypeScript, Vite, native Canvas and Web Audio. Pure rules live in `src/core/courier.ts` and `src/core/tx-effects.ts`; pages in `src/flow/`; score UI in `src/score/`; the API in `server/` and `api/`; database schemas in `migrations/`. Phaser remains installed for archived prototypes/tests and is absent from the production browser graph.

Use the [current rules](docs/COURIER_RUN.md) for development. Superseded design documents have been removed. Asset provenance and dependency licenses are documented in [THIRD_PARTY.md](THIRD_PARTY.md). Local databases, personal scores, environment files and generated test output are excluded from the repository; database migrations contain schema only.

## Feedback

Report bugs or suggest improvements to the game and lessons in [GitHub Issues](https://github.com/yutaro21jp/mempool-panic/issues). The shared footer links there in both languages. The source repository is [yutaro21jp/mempool-panic](https://github.com/yutaro21jp/mempool-panic); the [game is available on Vercel](https://mempool-panic.vercel.app).
