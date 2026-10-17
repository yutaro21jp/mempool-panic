# Third-party notices and asset provenance

Checked against the installed packages and `package-lock.json` on 2026-10-17. This file records dependency licenses and asset sources; it does not assign a license to MEMPOOL PANIC as a whole.

## Fonts shipped to browsers

| Font | Package / asset | License and full notice |
| --- | --- | --- |
| Press Start 2P | `@fontsource/press-start-2p` 5.3.0 | Copyright 2012 The Press Start 2P Project Authors; [SIL OFL 1.1](public/licenses/press-start-2p-OFL.txt) |
| DotGothic16 | Local Japanese action-label subset | Copyright 2020 The DotGothic16 Project Authors; [SIL OFL 1.1](public/licenses/dotgothic16-OFL.txt) |

DotGothic16 was supplied through Google Fonts and is stored in `public/fonts/dotgothic16-buttons.ttf`, with its requested glyph manifest beside it. English font files are bundled through Fontsource. Players do not request a font CDN. The social-image generator also uses the local Press Start 2P font.

## Application libraries

| Library | Installed version | License | Actual use |
| --- | --- | --- | --- |
| qrcode | 1.5.4 | [MIT](public/licenses/qrcode-MIT.txt) | Browser invoice QR codes |
| nostr-tools | 2.13.0 | [Unlicense](public/licenses/nostr-tools-UNLICENSE.txt) | Server score-payment signatures/receipts and browser creator-Zap profiles, signing and receipt verification |
| light-bolt11-decoder | 3.2.0 | [MIT](public/licenses/light-bolt11-decoder-MIT.txt) | Invoice decoding on the server and in the donation UI |
| @scure/base | 1.1.1 | [MIT](public/licenses/scure-base-MIT.txt) | LNURL/bech32 encoding on the server and in the browser |
| pg (node-postgres) | 8.23.1 | MIT | PostgreSQL in the Node API |
| @vercel/functions | 3.10.1 | **Apache-2.0** | Vercel request/background-work and database-pool helpers |
| ws | 8.21.0 | MIT | Receipt-relay WebSockets in the Node API and local real-invoice server |

Full installed-package notices, including pg, @vercel/functions, ws and transitive crypto/database dependencies, are collected in [DEPENDENCY_NOTICES.txt](public/licenses/DEPENDENCY_NOTICES.txt). The file includes package names, versions, original notice sources and the lockfile hash. Some listed packages are installed dependencies without being included in the browser bundle. The unused optional `nostr-wasm` package is outside this collection; current payment paths use the JavaScript `nostr-tools/pure` entry point.

The Node receipt adapter uses ws even though package.json currently lists it under devDependencies. It is not a browser library. PostgreSQL and Vercel helpers also stay out of the browser bundle.

## Adapted donation code

The creator-Zap protocol flow in `src/donate/zap.ts` adapts yutaro.me's patched **nostr-zap 1.3.0**, copyright 2023 Sam Samskies, [MIT](public/licenses/nostr-zap-MIT.txt). It uses this project's nostr-tools and qrcode versions. The upstream package's UI and bundled dependencies are not fetched from a CDN. The adapted source retains its attribution header.

## Artwork and audio

- **Badger:** `public/art/badger-courier-v1.png` was generated with image_gen using the user's cartoon and plush references. The reference photos are not shipped. [Generation prompt and provenance](docs/BADGER_ASSET.md). This provenance record does not establish ownership of the reference character.
- **Creator avatar:** the user-requested existing `yutaro.me/images/yutaro.webp`, stored as `public/art/yutaro.webp`. It is the creator's profile image, not a stock game asset.
- **Blocks, TX envelopes, icons, diagrams and eight city landmarks:** original code-drawn geometry. Landmark reference photographs are not included. The mempool.space block layout informed the visual direction; its screenshots or code are not bundled as game artwork.
- **Social images:** generated from the same game artwork and fonts by `scripts/generate-social.mjs`.
- **Sound effects and BGM:** original Web Audio synthesis and the project's eight-bar melody/accompaniment. No third-party music recording or sound-effect file is bundled.

No separate license grant for the reference character or creator avatar is recorded here.

## Archived and development dependencies

Phaser **4.2.1**, copyright 2026 Richard Davey / Phaser Studio Inc., remains installed for archived prototypes/tests. Its [MIT notice](public/licenses/phaser-MIT.txt) is shipped, but the current browser entry point uses native Canvas and does not import Phaser.

These package licenses were checked locally; they are build/test tools rather than game-browser libraries:

| Tool | Version | Declared package license | Role |
| --- | --- | --- | --- |
| jsdom | 26.1.0 | MIT | DOM tests |
| @electric-sql/pglite | 0.5.10 | Apache-2.0 | Local PostgreSQL integration tests |
| sharp | 0.35.5 | Apache-2.0 | Offline image generation |
| opentype.js | 1.3.4 | MIT | Font outlines for social images |
| esbuild | 0.25.12 | MIT | Build and offline artwork tooling |
| Vite | 7.3.7 | MIT | Development/build server |
| TypeScript | 5.9.3 | Apache-2.0 | Type checking |
| Vitest | 4.1.12 | MIT | Automated tests |

Their full notices and those of their development dependencies remain in the installed npm distributions. No claim about the license of an entire toolchain is inferred from a wrapper package's license.

## Maintaining notices

After dependency updates, run `npm ci` and `node scripts/generate-notices.mjs`, review this inventory, and build again. The generator copies complete LICENSE/NOTICE files, or the full license section of a package README, without rewriting the upstream permission or copyright text. It fails for missing notices in the collected set. Vite copies `public/licenses/` to `dist/licenses/`.
