# Vercel plan suitability and resource use

Checked 2026-10-17 against the official [Hobby plan](https://vercel.com/docs/plans/hobby), [fair-use guidelines](https://vercel.com/docs/limits/fair-use-guidelines), [Fluid Compute usage](https://vercel.com/docs/functions/usage-and-pricing) and [CDN cache rules](https://vercel.com/docs/caching/cdn-cache).

## Plan suitability comes before capacity

Hobby is for non-commercial personal use. Vercel explicitly excludes asking for donations from commercial usage, but includes requesting/processing payment and selling a service. The 21-sat leaderboard entry exchanges payment for publication: treat that as commercial use requiring Pro/Enterprise or explicit confirmation from Vercel. Calling it a donation does not change its payment-for-entry behaviour. The independent creator Zap has no entry/unlock benefit and is a donation.

The intended plan remains Hobby at the owner’s request. The current payment-conditioned entry flow has not been confirmed eligible by Vercel. This work does not upgrade a Vercel plan, deploy, disable the existing entry feature or change the 21-sat price. The game/entry code remains available for local testing and a suitable production plan. Deployment instructions must not present a compatible daily cron as evidence that paid publication is permitted on Hobby.

The published Hobby allowance currently includes 100 GB Fast Data Transfer, 10 GB Fast Origin Transfer, 1 million CDN requests, 1 million function invocations, 4 active CPU hours and 360 GB-hours of provisioned memory. These are plan allowances, not a benchmark or a traffic guarantee. Exceeding Hobby limits can suspend use until its reset; external PostgreSQL has its own allowance and billing.

## Implemented reductions

| Path | Resource behaviour |
| --- | --- |
| Title, reader, gameplay, scenery, audio | Static files; Canvas/Web Audio run in the browser. No per-frame API, server rendering, hosted AI or runtime image transformation |
| Free run start | One small request binds the run's seed/rules/time before play, while play proceeds immediately |
| Unposted game over | Local outbox only. No replay request and no automatic leaderboard fetch |
| Open ranking-entry popup | Verify the recorded run once. Retry remains available on failure; an invoice still requires a verified run and explicit form submission |
| Public leaderboard | One response contains entries plus public payment/local-mode metadata, replacing separate challenge+board reads |
| Origin board admission | Anonymous, Authorization-bearing and fresh reads share the 120 GET/minute/IP budget. Rejected reads skip the entries query and maintenance lease; rate accounting still uses its own database operations |
| Shared read caching | Anonymous public board/challenge responses have Vercel CDN freshness 30s + stale-while-revalidate 30s. Browser max-age stays zero. Owner credentials are omitted on public reads; Vary: Origin remains |
| Result's leaderboard | Authenticated `?fresh=1`, no-store, bypasses shared cache so a just-paid record is visible immediately |
| Pending payment | Poll every five seconds only while its entry popup is visible. Closing/hiding stops timers; reopening/returning checks immediately. Concurrent checks are coalesced |
| Recovery after leaving | Existing daily cron and leased board-visit reconciliation remain. Challenge requests no longer run maintenance. No guaranteed two-minute recovery without traffic; opening an owned payment checks immediately |
| Hashed JS/CSS/fonts | Existing one-year immutable browser cache |
| Versioned Badger PNG | One-year immutable cache and lossless compression: 886,667 → 817,741 bytes, 7.8% smaller, identical decoded RGBA |

With a working score API, an ordinary run that never opens entry previously made start + replay + board requests. It now makes only start: **3 → 1 calls**, and skips the expensive replay altogether. Entry/payment requests are additional. This is a source/test-level request count, not a measured reduction in the Vercel dashboard.

CDN hits avoid function/database work but still count as CDN requests/transfer. Shared caches are partitioned by region/URL/Vary and can be cold; do not assume one global database call every 30 seconds. The public board can be briefly stale; the just-paid player's fresh view and all invoice/owner/error responses are uncached. Publishing still requires server-side score and signed-receipt verification.

## Production readback still needed

After deployment, confirm cache MISS→HIT with `x-vercel-cache`, owner/status responses are not shared, a paid result uses the fresh board, and closed/hidden tabs stop polling. Observe real invocations, active CPU, memory, transfer, database queries and errors. No Vercel usage dashboard, production CDN or production database was accessed here. Long replay verification and actual payment are still separate release checks.

Keep font/art versions correct before increasing cache lifetimes. Do not remove score verification, reduce frame rate, shrink artwork or delay a visible payment confirmation merely to reduce resource use.
