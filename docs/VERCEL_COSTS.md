# Vercel plan suitability and resource use

Checked 2026-10-18 against the official [Hobby plan](https://vercel.com/docs/plans/hobby), [fair-use guidelines](https://vercel.com/docs/limits/fair-use-guidelines), [Fluid Compute usage](https://vercel.com/docs/functions/usage-and-pricing) and [CDN cache rules](https://vercel.com/docs/caching/cdn-cache).

## Plan suitability comes before capacity

Hobby is for non-commercial personal use. Vercel explicitly excludes asking for donations from commercial usage, but includes requesting/processing payment and selling a service. The 21-sat leaderboard entry exchanges payment for publication: treat that as commercial use requiring Pro/Enterprise or explicit confirmation from Vercel. Calling it a donation does not change its payment-for-entry behaviour. The independent creator Zap has no entry/unlock benefit and is a donation.

The intended plan remains Hobby at the owner’s request. The current payment-conditioned entry flow has not been confirmed eligible by Vercel. Production uses `PAYMENT_MODE=wos`; the billing plan and 21-sat price are unchanged. Hosting-plan eligibility is still unconfirmed. The game/entry code remains available for local testing and a suitable production plan. Deployment instructions must not present a compatible daily cron as evidence that paid publication is permitted on Hobby.

The published Hobby allowance currently includes 100 GB Fast Data Transfer, 10 GB Fast Origin Transfer, 1 million CDN requests, 1 million function invocations, 4 active CPU hours and 360 GB-hours of provisioned memory. These are plan allowances, not a benchmark or a traffic guarantee. Exceeding Hobby limits can suspend use until its reset; external PostgreSQL has its own allowance and billing.

## Implemented reductions

| Path | Resource behaviour |
| --- | --- |
| Title, reader, gameplay, scenery, audio | Static files; Canvas/Web Audio run in the browser. No per-frame API, server rendering, hosted AI or runtime image transformation |
| Free run start | One small request binds the run's seed/rules/time before play, while play proceeds immediately |
| Unposted game over | Local outbox only. No replay request and no automatic leaderboard fetch |
| Open ranking-entry popup | Verify the recorded run once. Retry remains available on failure; an invoice still requires a verified run and explicit form submission |
| Public leaderboard | One response contains entries plus public payment/local-mode metadata, replacing separate challenge+board reads |
| Origin board admission | Anonymous, Authorization-bearing and fresh reads share the 120 GET/minute/IP budget. Rejected reads skip the entries query; rate accounting still uses its own database operations |
| Browsing maintenance | Public/fresh leaderboard visits do not claim a DB lease, query unfinished invoices or run cleanup. Owned payment checks and the existing daily authenticated cron retain recovery |
| Shared read caching | Anonymous public board responses have Vercel CDN freshness 15 minutes + stale-while-revalidate 30s; challenge responses retain 30s + 30s. Browser max-age stays zero. Owner credentials are omitted on public reads; Vary: Origin remains |
| Result's leaderboard | Authenticated `?fresh=1`, no-store, bypasses shared cache so a just-paid record is visible immediately |
| Unposted result's leaderboard | Uses the anonymous shared-cache read; only a confirmed posted entry requests the fresh owned board |
| Overlapping browser reads | Same-client reads of the same URL share one in-flight request, including retries/rapid clicks. Completed reads are not retained, writes remain separate, and fresh/public paths never share a response |
| Expired abandoned starts | Only unverified starts older than 48h with no invoice or leaderboard link are deleted, at most 512 per batch. Starts trigger provider-independent cleanup, sharing in-flight work and rechecking after full batches; daily cron also sweeps. Verified drafts and payment records remain |
| Unsupported HTTP methods | Return 405 before persistent rate accounting; method names cannot create unlimited rate-limit keys |
| Origin rate accounting | One atomic `INSERT ... RETURNING` replaces an increment plus a separate read. Concurrent admissions retain the same limits; rejected requests no longer keep incrementing the capped counter |
| Run metadata reads | Status and verification load the needed run columns without repeatedly transferring its stored replay log from PostgreSQL. Replay storage, server verification and paid records are preserved |
| Pending payment | Poll every five seconds only while its entry popup is visible. Closing/hiding stops timers; reopening/returning checks immediately. Concurrent checks are coalesced |
| Recovery after leaving | The existing daily authenticated cron recovers closed-dialog payments; opening an owned payment checks immediately. Board/challenge browsing never starts maintenance |
| Hashed JS/CSS/fonts/avatar | One-year immutable browser cache. The Japanese button font and creator avatar are now emitted with content hashes; their bytes are unchanged |
| Versioned Badger PNG | One-year immutable cache and lossless compression: 886,667 → 817,741 bytes, 7.8% smaller, identical decoded RGBA |

With a working score API, an ordinary run that never opens entry previously made start + replay + board requests. It now makes only start: **3 → 1 calls**, and skips the expensive replay altogether. Entry/payment requests are additional. This is a source/test-level request count, not a measured reduction in the Vercel dashboard.

CDN hits avoid function/database work but still count as CDN requests/transfer. Shared caches are partitioned by region/URL/Vary and can be cold; do not assume one global database call every 15 minutes. The public board can be up to 15 minutes and 30 seconds stale; the just-paid player's fresh view and all invoice/owner/error responses are uncached. Publishing still requires server-side score and signed-receipt verification.

## Per-play estimate

A normal free run makes one start request. Choosing entry adds one replay verification, one invoice request, N owned payment-status polls and one fresh board request: **4 + N API calls**, excluding the initial public board and static files. For a 30-second payment wait, six 5-second polls make about ten API calls. Retries/manual checks add calls. A public board cache hit avoids its function/database work; all CDN requests still count. Production uses WoS payments. The count describes the code path; real paid settlement and per-registration billed CPU have not been measured.

Replay-only local Node.js 24.2.0 samples (seed 42, five repetitions each) used about 54ms CPU for a 31-second run, 102ms for a 121-second run, and 486ms for a 601-second run. Their event JSON was approximately 1KB, 4.5KB and 24KB. These exclude SQL/network/provider work, database/index overhead, WAL and cold starts, and are not Vercel CPU measurements or guaranteed per-registration storage sizes.

Neon meters database compute by CU × active hours, including the idle period before suspension; SQL statements are not individually priced. At 0.25 CU, five idle minutes before scale-to-zero consume about 0.0208 CU-hours. Several players sharing that interval do not each incur a separate five-minute interval. Sustained activity at 0.25 CU for 30 days uses about 180 CU-hours, above Free's 100 CU-hours/month. Traffic patterns matter more than a single lightweight query. See [Neon pricing](https://neon.com/pricing) and [scale to zero](https://neon.com/docs/introduction/scale-to-zero). Do not add keepalive pings or frequent maintenance cron jobs: they would keep the database awake.

Initial image delivery, long replays, repeated reloads, many visible pending-payment dialogs and continuous traffic can become the larger consumers. Browser caching and the bounded cleanup above reduce repeated delivery and abandoned rows without reducing gameplay quality. Real Vercel CPU/memory and Neon usage still need observation under representative traffic; actual paid settlement remains a separate check.

Keep font/art versions correct before increasing cache lifetimes. Do not remove score verification, reduce frame rate, shrink artwork or delay a visible payment confirmation merely to reduce resource use.
