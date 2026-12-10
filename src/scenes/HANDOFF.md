# Scenes handoff

## Entry and lifecycle

The entry point configures the real Core, campaign, Meta and UI before registering Boot, Menu, LevelMap and Game. Boot loads the workshop atlas and theme from the Vite Pages base and starts Menu. Game accepts `{ levelId }` and creates a fresh Core game and Meta attempt on every start. Decision #10 is enabled. The fixture ports are used only by the isolated Scenes tests.

A drag locks to one axis and previews movement using the current board snapshot. On release it sends one command with the snapped cell count, or one extra step when the gift crosses its exit threshold. A release at the starting cell sends no command. Core movement events drive the snap, delivery and spawn sequence. A terminal popup waits for that sequence to finish. DialogFlow rejects duplicate and stale actions. The scene clock runs during ad dialogs and pauses on blur, hide, or landscape. The gameplay clock settles visible elapsed time at HUD changes, before commands and before suspension. Orientation changes refresh Phaser's FIT scale. The rotate prompt covers the viewport in landscape and suspends scene input until portrait returns.

The board uses one cached table, one sprite per gift and three per conveyor. Decision #11 seeds each sleigh or sack from the level and exit IDs. The delivery event starts the slide and arc, then the current Core snapshot determines whether that colour's conveyors retire together. While the level is in play, queued and on-board surplus gifts keep their conveyors usable even after an explicit colour goal reaches zero. The final win popup allows the farewell to finish.

Delivery sparkles, sack snow and victory each reuse a preallocated emitter, with a combined live cap of 228. Visibility suspension pauses all three emitters and the scene's tweens. Phaser destroys scene-owned emitters and tweens on shutdown.

## Verification

- Node 22, offline. All 128 repository tests passed, including 30 base and four twist solver replays. The production build passed and emitted a separate Phaser chunk. Exact npm scripts ran in a temporary copy with local dependencies because the worktree links to a read-only Vite cache. Both commands also passed in the worktree with the runner config loader.
- An additional temporary smoke test exercised Boot → Menu → Map → tutorial drag → win → next level, shop confirmation, early-close and completed double reward, paid time, loss and rewarded revival. It used real scene and popup callbacks, Core, Meta and campaign data with simulated Phaser rendering, input and clock services.
- The production build contains all requested atlas frames and the three boot assets. HTML, JavaScript and boot assets total 1.37 MB before compression.
- Browser and device verification remains open for touch, rotation, hide/return, Canvas/WebGL appearance, peak draw count and frame rate. Live Pages was outside the offline run.

Boot, Menu and LevelMap share a standalone workshop backdrop and one pooled snow emitter per active scene, capped at 60 flakes. The paged trail shows one earned star per clear. A Node-based Phaser Canvas smoke check exercised loading, menu settings and shop, blur/focus, page navigation, locks, the earned star and level launch. WebGL and phone frame rate still need device verification.

## Cozy Workshop game screen

The board fits the outlines of the table, full-cell docks and receiver rows between the HUD and wallet. Recessed exits that share a corner use a wooden mounting plate. Game preloads parcels.png with parcels.json, a triple-resolution atlas of campaign gifts indexed by colour, dimensions and axis for web and Unity. Unlisted gift shapes use the cached vector fallback. Ribbon, bow and medallion dimensions stay fixed. The game shares the backdrop and controls from the menu/map worktree and loads the backdrop on demand. Workshop snowfall and the three game emitters have a combined live cap of 288.

Integration verification passed 131 tests, the production build and a Node-based Phaser Canvas smoke check covering a tutorial drag through delivery, conveyor retirement and win, then all 30 campaign boards. The four emitters cap live particles at 288. Phone frame rate and WebGL appearance still need device verification.
