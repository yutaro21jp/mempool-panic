# Documentation

The current game is the Badger courier runner, **block-run-8**. Use the documents below for development, verification and deployment. Superseded card-game and WAIT & JUMP design documents have been removed.

## Current documents

| Document | Purpose |
| --- | --- |
| [English README](../README.md) / [日本語README](../README.ja.md) | Play, local setup, score posting and current release status |
| [COURIER_RUN.md](COURIER_RUN.md) | Authoritative current game rules and replay versions |
| [SCORE_POSTING.md](SCORE_POSTING.md) | All-time leaderboard, anonymous run ownership, 21-sat payment, recovery and limits |
| [VERCEL_DEPLOYMENT.md](VERCEL_DEPLOYMENT.md) | Single-project Vercel + PostgreSQL setup; production checks still outstanding |
| [VERCEL_SETUP.ja.md](VERCEL_SETUP.ja.md) | 公開可能な日本語の設定手順。DB接続情報・秘密値は含めない |
| [VERCEL_COSTS.md](VERCEL_COSTS.md) | Hobby eligibility, request/cache reductions and production usage checks |
| [ROADMAP.md](ROADMAP.md) | Implemented features and remaining release work |
| [DESIGN.md](DESIGN.md) | Current visual, controls, learning and audio decisions |
| [BADGER_ASSET.md](BADGER_ASSET.md) | Sprite source, rendering and original generation prompt |
| [THIRD_PARTY.md](../THIRD_PARTY.md) | Asset provenance and dependency license notices |
| [VERIFICATION.md](VERIFICATION.md) | Dated evidence; newest results first, historical checks below |

Current score: delivered TXs + full-delivery streak bonuses. Current pickup ratio: FAST/SLOW/BIG/SMALL = 3/3/1/1 per eight envelopes, with at most two identical kinds in a row. The board is all-time. Public hosting/database setup and real paid publication have not been completed here.

Local databases, personal scores, private environment files and generated output are excluded from publication. The migrations create the schema without importing local play records.
