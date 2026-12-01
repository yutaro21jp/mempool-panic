# Optional all-time leaderboard entry

Implemented locally in v0.7.0. Deployment and real paid confirmation are still outstanding. Free play and retry never wait for the score API or a wallet.

## System at a glance

| Question | Current behaviour |
| --- | --- |
| What is registered? | One verified play result, not a user account |
| Who receives the fee? | `yutaro@walletofsatoshi.com` through a fixed 21-sat WoS invoice |
| When does a record appear? | After the server verifies the matching signed payment receipt |
| What if a name is reused? | A separate run appears; the old record is not overwritten |
| Does the board reset daily? | No. It ranks all dates and rules versions together |
| Can another person overwrite my entry? | No update endpoint; published rows reject updates/deletes. Display names themselves are not reserved |
| Where is the data? | Local development uses SQLite; Vercel Production uses a dedicated Neon PostgreSQL database |
| Is production working? | Static game and a migrated Production-only Neon database are configured; 21-sat WoS entry is enabled; real settlement is unverified |

## Player flow

The result overlay keeps the gameplay cabinet dimensions. RUN AGAIN stays free. ADD TO LEADERBOARD / ランキングに載せる shows 21 SATS and opens a native modal dialog; Escape or × closes it without losing the result. Forms, all-time scores, QR and invoice actions live in that dialog, not below the game.

The title also links to a dedicated read-only board at `/#leaderboard`; it does not require a run. The same header/footer and language controls apply. The route survives reload. Format help appears only after an invalid name, and posting details/pending submissions are collapsed.

A leaderboard name is a public display name for this result, not an account or wallet registration. Names accept 1–16 letters/numbers, spaces and `. _ -`, after NFC normalization and trimming. One-character Japanese names are allowed. Names are rendered as text. The name is frozen when the run's invoice is first created.

Game over only saves the result locally. Opening the entry dialog triggers server replay once; failed verification can be retried. An explicit form submission after successful verification creates the 21-sat invoice. No entry appears until the server confirms settlement. A paid invoice publishes one entry, including after a lost response or retry. Pending invoices survive reload/free retries in local storage; the server also reconciles payments after the browser closes. Local storage denial does not block the game, but removes cross-reload recovery.

Pending invoices are checked every five seconds while the entry dialog and browser tab are visible. Closing the dialog or hiding the tab stops polling; reopening/returning checks immediately. A visible payment confirmation keeps its original cadence. Public board reads use a 15-minute shared CDN cache (plus up to 30 seconds during revalidation); the result dialog uses an authenticated uncached board so a just-paid entry is immediately available.

## Local development

Node 20.19+ / 22.12+ and the system `sqlite3` CLI are required. `npm run dev` serves both Vite and `/api/*`, applies ordered migrations and stores SQLite in ignored `.local/arcade.sqlite`.

Normal `npm run dev` uses mock payments, labelled TEST MODE / NO PAYMENT. SIMULATE PAYMENT exercises server-confirmed publication without a payable QR.

`npm run dev:lightning` explicitly selects real WoS payments, bound to `127.0.0.1:5191`. It uses `.local/lightning.sqlite`, separate from mock scores, and disables mock settlement. The dialog marks LOCAL LEADERBOARD / REAL 21 SATS; the details identify the receiving address and local-only storage. No wallet key is needed. The local server queries Nostr relays via Node WebSocket with time/input limits and runs the same two-minute reconciliation sweep. Leave `VITE_API_BASE_URL` unset to use this local API. No invoice is created on startup or merely opening the dialog.

`npm run preview` serves the static build only and does not run the score API.

## Server boundary

- `POST /api/runs/start`: accepts a uint32 per-run effect seed and current rules version, binds them to a server run ID/UTC date/start time; repeated client ID is idempotent for its owner and cannot replace the seed. The server generates a seed when omitted.
- `POST /api/runs/finish`: bounded 8 ms jump log and terminal time, owner/time/schema checks and deterministic `replayCourier`; claimed score is ignored.
- `POST /api/payments/invoice`: verified run + display name; amount is fixed at 21 sats on the server; unique run invoice and concurrent creation claim.
- `GET /api/payments/status?invoiceId=...`: owned invoice, server receipt verification, publication/expiry/recovery.
- `GET /api/leaderboard`: anonymous all-time top 50 plus public payment/local-mode metadata, score descending then confirmed registration time/run ID; own paid rank can exceed 50. Anonymous successful reads allow Vercel CDN caching for 15 minutes plus 30 seconds stale-while-revalidate. `?fresh=1` requires owner authentication and is no-store.
- `GET /api/challenge`: current UTC date, rules version and payment mode; no shared daily effect seed. Successful anonymous reads use the same short CDN policy. Owner, invoice and error responses stay no-store.
- `POST /api/dev/settle`: mock development/test only; not enabled in the Vercel entry point.

An anonymous 256-bit browser capability owns its runs/invoices; only its SHA-256 digest is persisted server-side. Nicknames are not authentication. JSON requests are capped at 750 KB, logs at 20,000 events / one active hour, and new verification at 24 hours after start. These verification caps do not end free gameplay. IP rate limits, explicit CORS origins, immutable verified logs, SQL constraints and atomic paid-entry writes protect the API. Replay verification does not prove human input or eliminate bots.

All leaderboard reads reaching the API share the existing 120-GET-per-minute IP budget with owned GETs, including anonymous cache misses, Authorization-bearing reads and `fresh=1`. Query parameters and capability rotation do not create a separate allowance. An over-budget request returns an uncached 429 before reading entries. CDN hits do not reach this check. Rate accounting itself still uses database operations; it does not bound all origin invocations or replace infrastructure traffic controls. Public leaderboard access, authenticated fresh reads and their cache policies remain distinct.

`block-run-8` retains two-stage effects and per-play shuffling, with three FAST, three SLOW, one BIG and one SMALL per eight envelopes, never three identical kinds in a row. Roomier long platforms split existing TXs across two interior envelopes; terrain, TX totals and score formulas stay fixed. Saved v7 runs retain the original one-envelope layout and effect ordinals. The browser generates and submits the seed concurrently with immediate free play; the response must match its seed and rules before that run can be offered for posting. Finish replays only the seed/version stored at start, ignoring claimed scores. This does not establish server-selected randomness or equal difficulty across seeds. Saved `block-run-5/6/7` runs still replay under their original rules and appearance ratios. The leaderboard retains paid records across all dates and rules versions; names and scores are append-only.

## Wallet of Satoshi

The adapter uses `yutaro@walletofsatoshi.com` and [LNURL-pay](https://github.com/lnurl/luds/blob/luds/06.md) with [NIP-57 Zap receipts](https://github.com/nostr-protocol/nips/blob/master/57.md). It requires `allowsNostr` and an advertised receipt signer. The local invoice check on 2026-10-17 observed those fields and no [LUD-21 verification endpoint](https://github.com/lnurl/luds/blob/luds/21.md); this implementation therefore confirms payment through signed Zap receipts.

An ephemeral signed Zap request contains no nickname, score, run ID or owner token. Its keys do not control funds and are not saved. Payment creates a public Nostr receipt, disclosed in the dialog. The actual receiving destination is the WoS Lightning address.

Before accepting an invoice, the adapter checks exact 21,000 msat amount, payment hash, expiry and the SHA-256 commitment to its signed request. Confirmation requires the metadata-advertised WoS signer, valid Nostr signature, exact invoice, recipient and request, and a valid preimage if supplied. Duplicate critical tags and edited cached-verification objects are rejected. LNURL fetches restrict HTTPS hosts and redirects; relay queries have time/size limits. Confirmation trusts the provider's signed receipt. The lightweight BOLT11 decoder validates format/checksum and commitments, not the invoice's ECDSA signature; the paying wallet validates that signature.

Receipt relay frames are treated as untrusted data. Only array-shaped EVENT/EOSE envelopes with the expected subscription and field shapes are consumed. Malformed JSON, primitives and object-shaped protocol frames are ignored; unexpected dispatch errors fail only the affected query. The four-second timeout, 100,000-character aggregate limit, 30-event cap and independent cryptographic receipt checks remain in place. A healthy relay can still supply a receipt when another relay fails.

Two independent public relays are queried by default. Reconciliation rotates through pending/expired invoices from the preceding seven days, so old failed relay checks cannot starve later payments. The Vercel traffic/cron schedule is described below. Manual owned status checks can still recover older invoices. Expiry does not create another invoice for the same run or discard a later valid payment receipt.

## Deployment and remaining checks

The prepared deployment puts the frontend and Node API in one Vercel project. `api/index.ts` handles `/api/*` through a rewrite; PostgreSQL is connected through a Marketplace integration such as Neon. Cloudflare configuration and deployment dependencies have been removed. The game is deployed to Vercel and Neon Free is connected only to Production, with migrations applied and `PAYMENT_MODE=wos`. A real unpaid 21-sat production-settings invoice and its pending state have been checked; no test funds were sent. Full instructions: [VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md).

PostgreSQL statements bind values separately, and payment publication uses an explicit transaction. Database constraints prevent duplicate invoices/entries; triggers reject updates or deletes of published records. The local SQLite database applies equivalent entry-protection triggers. A migration command uses an advisory lock, checksums and a single transaction; it is never run automatically during a public request.

Normal status checks reconcile owned payments immediately. Board and challenge visits never schedule maintenance or claim a database lease. A secret-protected daily Vercel Cron recovers unfinished payments even when the owner has closed the dialog. Its interval fits Hobby scheduling restrictions, but does not make paid publication eligible for Hobby. Closed-dialog recovery waits for the next daily cron; reopening the owned invoice checks it immediately. No mock-settlement route is enabled in the Vercel entry point. See [plan suitability and consumption](VERCEL_COSTS.md).

On 2026-10-17, local HTTP checks covered `paymentMode=wos`, `local=true`, a replay-verified run and an actual **unpaid** 21-sat WoS invoice with future expiry and the correct request commitment. Relay-backed status was `pending`, mock settlement returned `NOT_FOUND`, and that local board had no entries. No funds were sent. Synthetic signed-receipt, SQLite and PGlite tests do not establish real paid publication or deployed PostgreSQL/WebSocket behaviour.

## Creator Zap and result sharing

The result screen and shared footer offer a separate, optional creator Zap using yutaro.me’s verified npub and existing avatar. This donation does not publish a leaderboard entry or unlock play. The arcade dialog supports amount presets/custom sats, an optional message, anonymous-by-default signing, QR/copy/wallet actions, recoverable errors and receipt-confirmed success. Closing/reopening retains a pending donation invoice in memory, but donation recovery does not survive a page reload. The score-entry outbox described above does survive reload. No WebLN auto-payment is used. The MIT-attributed protocol adaptation reuses the existing Nostr and QR dependencies with a synchronously opened lightweight dialog and lazily loaded payment/QR modules. Verified public recipient metadata is cached for five minutes; no invoice is created by preloading. Synthetic signed requests/receipts, mismatches, unsafe errors, modal lifecycle and initialization races are tested; a live creator donation has not been paid or verified.

X sharing opens a localized composer with game score and delivered TX count, plus a new-best line where applicable. SITE_URL is shared with OGP configuration; private/local origins are omitted. The public URL is deliberately deferred until the user selects one. No automatic X post is made.
