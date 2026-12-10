# Scenes handoff

## Audio

Scenes and UI share the gesture-unlocked Web Audio bus in `src/scenes/audio/AudioBus.ts`. Menu and the debug map select `menu_loop`, and Game selects `game_loop` after accepting an attempt. Settings update the bus immediately, and `watchScene` forwards suspension. Cue and music IDs in `src/scenes/audio/ids.ts` match future Unity clip names. Both beds and all cues are generated in code. Unity-ready OGG exports are in `art/audio/`, including the urgent timer variant. To use an optional Suno track, place it at `public/assets/audio/music.mp3` before building. The bus loads it after the first gesture when music is enabled.

The delivery launch uses the 55 ms `belt_whoosh` variant of `gift_delivery`. Its Unity clip is `art/audio/gift_delivery_belt_whoosh.ogg`. The landing bell plays when the gift reaches its receiver slot.

## Entry and lifecycle

The entry point supplies the Core, campaign, `MenuMeta` port and UI. Boot loads the menu and workshop atlases from the Vite base URL and starts Comic for unseen saves. Comic uses frames `panel1`–`panel4` from `public/assets/comic.png` and `comic.json` when available and generates numbered panels for missing frames. Finish or skip opens Menu. Settings starts Comic with `{ replay: true }` to leave the save untouched.

Menu starts the level returned by `currentLevel()`. Game accepts `{ levelId }` and opens a fresh attempt. It settles a loss on retry or exit and uses stored time before charging coins or offering rewarded time. Wins return to Menu with the first-clear decoration reward. Meta can start an automatic interstitial countdown on the win transition or on retry or exit after a loss. Closing the countdown early continues the transition.

In Vite development, use `?decor=0` through `?decor=8` to preview the tree and furniture without changing saved progress. Use `?map=1` to open the debug level map. The entry point imports the debug map scene only in development. The regular campaign returns to Menu and displays the final state there. The leaderboard is a separate menu screen with a continuous ranking list and a pinned player row.

The gift and its shadow follow pointer displacement in pixels, sweeping both axes together against the full footprint and discarding blocked displacement while preserving motion along obstacles. On release the gift snaps to the nearest reachable anchor. An outward pointer movement or release delivers when the leading face is at least 0.6 cell beyond a matching exit. The gift follows fractional lateral offsets within the opening and returns to board movement if the finger leaves the lane. A release at the starting anchor sends no command unless it crosses an exit. Shaped gifts use the occupied cells for rendering and hit tests. Core movement events drive snaps and deliveries. A terminal popup waits for the current movement or delivery animation to finish. DialogFlow rejects duplicate and stale actions. The scene clock runs during ad dialogs and pauses on blur, hide, or landscape. The gameplay clock settles visible elapsed time at HUD changes, before commands and before suspension. Orientation changes refresh Phaser's FIT scale. The rotate prompt covers the viewport in landscape and suspends scene input until portrait returns.

The board uses one cached table, one sprite per gift and three per conveyor. Decision #11 seeds each sleigh or sack from the level and exit IDs. The delivery event starts the slide and arc, then the current Core snapshot determines whether that colour's conveyors retire together. A colour’s conveyors stay active until its last gift is delivered. The final win popup allows the farewell to finish.

Delivery sparkles, sack snow and victory each reuse a preallocated emitter, with a combined live cap of 228. Visibility suspension pauses all three emitters and the scene's tweens. Phaser destroys scene-owned emitters and tweens on shutdown.

## Verification

- Node 22, offline. All 128 repository tests passed, including 30 base and four twist solver replays. The production build passed and emitted a separate Phaser chunk. Exact npm scripts ran in a temporary copy with local dependencies because the worktree links to a read-only Vite cache. Both commands also passed in the worktree with the runner config loader.
- An additional temporary smoke test exercised Boot → Menu → Map → tutorial drag → win → next level, shop confirmation, early-close and completed double reward, paid time, loss and rewarded revival. It used real scene and popup callbacks, Core, Meta and campaign data with simulated Phaser rendering, input and clock services.
- The production build contains all requested atlas frames and the three boot assets. HTML, JavaScript and boot assets total 1.37 MB before compression.
- Browser and device verification remains open for touch, rotation, hide/return, Canvas/WebGL appearance, peak draw count and frame rate. Live Pages was outside the offline run.

Boot, Menu and LevelMap share a standalone workshop backdrop and one pooled snow emitter per active scene, capped at 60 flakes. The paged trail shows one earned star per clear. A Node-based Phaser Canvas smoke check exercised loading, menu settings and shop, blur/focus, page navigation, locks, the earned star and level launch. WebGL and phone frame rate still need device verification.

## Cozy Workshop game screen

The board fits the outlines of the table, full-cell docks and receiver rows between the HUD and wallet. Recessed exits that share a corner use a wooden mounting plate. Decision #41 bakes five tone-on-tone patterns into cached triple-resolution gifts, including joined elbow, T and plus footprints. Gifts cycle through the patterns within each colour in level and gift ID order. Conveyor mouths use the exit colour. Receiver piles use the plain parcel atlas frames, which are also available for Unity exports. The game shares the backdrop and controls from the menu/map worktree and loads the backdrop on demand. Workshop snowfall and the three game emitters have a combined live cap of 288.

Integration verification passed 131 tests, the production build and a Node-based Phaser Canvas smoke check covering a tutorial drag through delivery, conveyor retirement and win, then all 30 campaign boards. The four emitters cap live particles at 288. Phone frame rate and WebGL appearance still need device verification.

## Main menu integration

On Node 22, all 158 tests and the production build passed. A Node-based Phaser Canvas smoke run covered purchases, wheel lock and visibility suspension, leaderboard paging, launching and clearing a level, decoration reveal, stored time, depleted lives, refill, campaign completion and save reload. First-clear points fly from Play to the decoration button. Each tap places one funded stage. Reduced motion uses fades, and star sparkles share a pool capped at 48 live particles. Phone touch, WebGL rendering and frame rate still need device verification.

Stages 5–8 add the armchair, fireplace, gifts and shelf lamp from the furniture atlas. Menu controls slide off screen during placement and fade for reduced motion. The 30 first clears fund stage 6. Use the decoration cheats to inspect stages 7 and 8. Fireplace embers share a second emitter capped at 16, for 64 live menu particles across both emitters.

The main menu reads daily and milestone rewards through `MenuMeta`. Its reward controls join the decoration slide-out, and milestone claims reuse the tree sparkle pool. The main menu has 42 pooled window flakes rendered by one masked Phaser Blitter. Visibility suspends their movement, and reduced motion leaves the stars already painted in the backdrop.

## Level startup and frame timing

Boot loads the shared menu and workshop atlases and warms the current board, parcel and HUD textures while its loading art stays visible. Audio stays gesture-unlocked. Menu loads furniture once progress or the debug preview can show it. Menu and the debug map load the shared dialog atlas. Menu also warms the active campaign grid and its board textures before Play. Opening an uncached grid directly from the debug map can still bake its table on entry.

Each attempt gets fresh Core state and reuses the level data and preview rules. Reachability still runs at pickup. Game and Menu show a loading panel when they request uncached assets and Boot is no longer covering the transition. The board, mascot and tree appear in the first gameplay frame. Ambient snow is added after the first render. Game's four particle pools have a combined live cap of 200. Any active WebGL glow still uses Phaser's shader.

Enable the cheat panel with `?cheats=1` and toggle **FPS/мс кадру** for average FPS and the worst frame over the last 120 rendered frames. The flag persists across page loads until `?cheats=0` clears it. With cheats enabled, the console reports scene init through first render for each accepted attempt.

## Level backgrounds

`backgroundForLevel` shuffles Warm, Night and Snow for each group of three level pairs using a fixed seed. Game requests only its selected alternate PNG when the file is present in `public/assets` and its texture is absent. A missing texture uses the Warm backdrop and theme. The HUD text colors follow the art handoff in `art/backgrounds/HANDOFF.md`. Use `Фон рівня` in the cheats panel to force a variant or return to automatic selection.

The board renderer bakes the tinted cells, rim and shadow into the table texture, keyed by theme, grid and exit openings. The resolved background selects the palette in `boardTheme.ts` for the table, dock mounting plates and entrance highlights. Each dock keeps its gift colour. The mouth and its glow fade with the dock when its colour is cleared. The table texture also stores the rim and shadow behind each mouth. As a dock fades, the board restores those pixels. Shared corners stay open until both docks retire. Each attempt starts with all mouths open.

Decision #38 adds a cached glow across each reachable mouth on hover or pickup. `BoardView.highlight` takes the reachable exit IDs from the same placements as SmoothDrag. A move or booster that changes the board invalidates the per-gift cache, and release clears the glow. The glow pulse pauses under dialogs, on win or loss, and during scene suspension. Reduced motion keeps the glow static. Each attempt counts Core delivery events by exit ID. Up to four pooled parcel sprites appear as gifts land, pop with motion enabled, and leave with their receiver when the colour clears.

For Unity, slice `conveyor-entrances.png` by palette row (72 px tall). Each row contains the one-, two- and three-cell mouth sprites (128, 256 and 384 px wide by 64 px tall). All face up at double resolution.

## Boosters

Game alone loads the optional `boosters` atlas on entry once a booster is unlocked. Generated textures cover missing frames and are cached across attempts. BoardView reserves a separate strip for the indicator and controls, plus the picker strip when Grinch is unlocked. The booster FX pools and other Game emitters share a 200-particle live budget.

## Axis-locked gifts

`BoardView.gifts` stores either a parcel image or an `AxisParcel` container. Both expose the same movement and sizing methods. Locked parcels use a clean gift frame and one cached triple-resolution arrow overlay. The parcel face owns input. Arrow tips sit at the bounding-box edge midpoints and shift along the edge only where a notch would expose an arrow to a neighbouring cell. Dragging dims the arrows and holds them still through blocked feedback. Reduced motion keeps them static.

For Unity, import `public/assets/axis-arrow.png` as a sprite. It faces right at triple resolution with the tip at (56, 32) from the top left. Rotate it around the tip at each anchor.
