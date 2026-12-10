# Scenes handoff

## Entry and lifecycle

The entry point configures the real Core, campaign, Meta and UI before registering Boot, Menu, LevelMap and Game. Boot loads the workshop atlas and theme from the Vite Pages base and starts Menu. Game accepts `{ levelId }` and creates a fresh Core game and Meta attempt on every start. Decision #10 is enabled. The fixture ports are used only by the isolated Scenes tests.

A drag sends one axis-aligned command. Core movement events drive the slide, delivery and spawn sequence. A terminal popup waits for that sequence to finish. DialogFlow rejects duplicate and stale actions. The scene clock runs during ad dialogs and pauses on blur, hide, or landscape. The gameplay clock settles visible elapsed time at HUD changes, before commands and before suspension. Orientation changes refresh Phaser's FIT scale. The rotate prompt covers the viewport in landscape and suspends scene input until portrait returns.

The board uses one cached table, one sprite per gift and three per conveyor. Delivery and victory each reuse one preallocated emitter. Their combined live cap is 196. Phaser destroys scene-owned emitters and tweens on shutdown.

## Verification

- Node 22, offline. All 128 repository tests passed, including 30 base and four twist solver replays. The production build passed and emitted a separate Phaser chunk. Exact npm scripts ran in a temporary copy with local dependencies because the worktree links to a read-only Vite cache. Both commands also passed in the worktree with the runner config loader.
- An additional temporary smoke test exercised Boot → Menu → Map → tutorial drag → win → next level, shop confirmation, early-close and completed double reward, paid time, loss and rewarded revival. It used real scene and popup callbacks, Core, Meta and campaign data with simulated Phaser rendering, input and clock services.
- The production build contains all requested atlas frames and the three boot assets. HTML, JavaScript and boot assets total 1.37 MB before compression.
- Browser and device verification remains open for touch, rotation, hide/return, Canvas/WebGL appearance, peak draw count and frame rate. Live Pages was outside the offline run.
