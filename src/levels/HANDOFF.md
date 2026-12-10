# Levels handoff

Import `getLevel(id, enableTwist = false)` from `src/levels/index.ts`. It returns a
detached `LevelData` for integer IDs 1–30. Level 1 is untimed and teaches two
rightward deliveries to the same conveyor. Levels 2–5 allow at least 40 seconds.
Other timers use 9 seconds per optimal move plus 10 seconds.

Decision #10 enables explicit colour goals and a FIFO spawn queue on levels
13, 19, 26 and 30. Both modes use the same board, initial gifts and exits. Each
mode has its own optimal solution with explicit step counts and a timer based on
that route.

Edit the layouts and routes in `src/levels/generate.mjs`, then run
`node src/levels/generate.mjs` to rebuild `levels/level-01.json` through `levels/level-30.json`.
The runtime loads those files directly. `levels/example.json` remains the ID 0 contract fixture.

The campaign introduces turns and conveyor queues in 1–5, larger gift footprints
and tighter boards in 6–12, and holes and inset or narrow conveyors in 13–20.
Split, L-shaped and plus-shaped boards arrive on 21–23 and axis locks on 24.
Level 29 gives a breather before the two-part finale.

The campaign gate validates the geometry, checks the difficulty bands and timer
formula, then independently solves all 30 base levels and four twists. Every
solver route and stored route must replay through Core to `Won` in the same
optimal move count within the 100,000-expansion solver budget.

On Node 22.19.0, two generator runs produced identical output. The full test
suite passed 142 tests and `npm run build` passed.
