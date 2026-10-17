# Current visual and interaction design

Current game: **block-run-8 Badger courier**. Rules: [COURIER_RUN.md](COURIER_RUN.md). This document describes the current runner; superseded prototype design documents have been removed.

## Direction and tokens

The game uses a dark arcade cabinet, orange Bitcoin destinations, cyan TX envelopes, solid block faces and a running pixel Badger. The left-to-right path distinguishes waiting transactions from inclusion in a block. Decorative scenery does not determine collisions or scores.

Semantic colour, spacing, type and artwork values live in `src/tokens.css`. Components consume those tokens. Press Start 2P supplies English pixel labels; the local DotGothic16 subset supplies Japanese action labels. Reading text remains ordinary HTML with readable Japanese fonts. SOUND ON/OFF stays English in both languages.

## Shared shell and controls

Title, game, reader and leaderboard use the same header/footer and outer content width. The footer aligns its first-row text and controls vertically, with a centered full-width English/Japanese invitation to report bugs or suggest game/lesson improvements through GitHub Issues below. The language control has fixed dimensions, so EN/日本語 does not shift its neighbours. The title keeps three simple solid blocks and a running Badger.

The cabinet retains its dimensions across ready, play, pause and result screens. Result content scrolls internally on short screens. Invoice, leaderboard and donation forms use body-mounted native dialogs instead of extending the cabinet. Keyboard focus and Escape/close controls return to the appropriate source control.

Orange primary controls have pixel silhouettes, a highlight, a dark lower lip and a pressed position. Cyan marks leaderboard entry and shows the 21 SATS price. JUMP has an up-arrow; retry has a loop; top PLAY has a pixel play mark. Start and retry do not carry redundant right arrows. On desktop JUMP is centered, with its keyboard hint to the side.

Tap anywhere in the play area to jump. Sound, language, pause, links and form controls retain their separate actions. Held keys and a second touch do not create repeated jumps. Result focus goes to the heading to reduce accidental retries from a held jump key. Leaderboard entry comes before retry; optional-entry text follows both.

## Readable game signals

All four pickup types stay blue, with large »/«/+ /− marks. Body pickups also differ in envelope size. The current weighted distribution is FAST/SLOW/BIG/SMALL = 3/3/1/1 per eight, with at most two identical kinds in a row. Colour is not the only signal. The 440/480-unit waiting trays split their existing TX load into two pickups at 30% and 62% of the width, adding about 13% more physical envelopes across the repeating course. Shorter trays keep their outgoing-jump recovery space.

Collected envelopes disappear; missed envelopes remain blue and scroll fully off the left edge. Large envelopes and multi-TX stacks retain their last visible edge. Missing one closes its pickup window once, while keeping its artwork visible.

Moving terrain carries no small explanatory labels. Waiting TXs, the next block and carried/target counts stay in fixed HTML positions. Pickup, delivery and rush notices briefly replace the existing status row above the course, leaving the character, platforms and gaps unobscured on mobile without changing cabinet dimensions. A fixed effect badge displays the current or landing-queued effect and ×2 at stage two. The camera leaves breathing room behind Badger while keeping upcoming gaps visible.

HOW TO PLAY is below the title and ready/result cabinet. Controls come first, followed by the Badger portrait and explanation, scoring and the four static envelope illustrations. It is removed during live play. On game over, the last delivered block receipt comes before HOW TO PLAY, so the current result is reviewed before the general guide. The six learning tabs start with a short plain-language definition before the diagram and a Badger note linking it to play. Full explanations, UTXOs, units and fee calculations remain visible under ordinary subheadings. Term definitions use spacing; one horizontal line separates the sources from the explanation. Opening the reader pauses gameplay. Topic selection stays visible, and the page opens at the top. Refresh retains the current route/topic. A quiet learning link also follows the share/Zap actions on game over; closing the reader restores the result and its ranking-entry state.

## Scenery and share images

Eight original pixel scenes alternate regions: Tokyo → New York → Bangkok → Paris → Cairo → London → Rio → Sydney. The title changes every six visible seconds; gameplay changes after three deliveries. Session storage carries the visible city from title to game. Pause and result screens retain the current city and travel offset.

The original landmark interpretations depict Tokyo Tower, Liberty, Wat Phra Kaew, Eiffel Tower, Giza's three pyramids, Elizabeth Tower, Christ the Redeemer and the Sydney Opera House. Far buildings, clouds, landmarks and roofs move at different fractions of foreground travel. Reduced-motion keeps decorative motion still; PANIC adds steady lights without flashing or camera shake.

Game overlays use a 72% dark scrim; score cards and controls remain opaque. Social cards are composed from the same drawing code, sprite and local font by `scripts/generate-social.mjs`. No final public domain is assumed.

## Sound and feedback

Original Web Audio music runs at 96 BPM on the title, 132 in play and 156 in PANIC. A click/tap/key gesture unlocks audio; loading a page alone does not start it. If PLAY is the first interaction, navigation immediately leaves the title. SOUND ON/OFF controls music and effects together.

Reader, leaderboard, pause and results stop BGM. Hidden/blurred windows stop music and pause gameplay. A strict new personal best gets a star, green highlight and a reduced-motion-aware entrance; ties do not celebrate. Effects are synthesized, not prerecorded audio assets.

Tab return retries interrupted audio; leaving explicitly suspends the context. SOUND OFF releases the engine; ON recreates it and gives a short confirmation chime. Safari routes synthesis through a single media player to avoid a running-but-silent Web Audio destination; Chrome keeps its direct output. The user confirmed Safari playback after this change. Automated lifecycle checks and human audio confirmation are recorded separately in VERIFICATION.md.

After the final short effect on a screen without BGM, output pauses and Safari's media player is muted. A wall-clock cutoff stops effect voices even if its audio clock or ended callback stalls; delayed play completion cannot restart idle output. The reported post-fall buzz has automated regression coverage, and the user confirmed that it now stops in Safari. The title's lesson link uses the same cyan as TXs, with a lighter underlined hover state, without changing layout dimensions.

X sharing opens a localized composer. The creator Zap uses the user's existing avatar and recipient, separate from ranking entry. Its dialog appears immediately; payment and QR modules load later. No payment invoice is issued merely by opening the dialog.

## Verification boundary

Engine/DOM tests cover state, input, copy, routing and payment lifecycle. Offline Canvas previews helped refine artwork. Neither substitutes for current browser screenshots, real phone touch/audio checks or human enjoyment. Current browser automation cannot connect to the host; historical card screenshots are not proof of the current runner's layout. See [VERIFICATION.md](VERIFICATION.md).
