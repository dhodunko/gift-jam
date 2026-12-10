# Levels handoff

Import `getLevel(id, enableTwist = false)` from `src/levels/index.ts`. It returns a
detached level for integer IDs 1–30. Level 1 is untimed and teaches two
rightward deliveries to one conveyor. Levels 2–5 allow at least 40 seconds.
Other timers use 9 seconds per optimal move plus 10 seconds.

Decision #13 allows a drag to follow a free path and turn corners. Starting
with level 3, the optimal route in every level needs at least one parking move.
Larger gifts arrive at 6, holes at 13, split/L/plus tables at 21–23, and axis
locks at 24. Peaks are at 10, 15, 20, 25 and 30.

Twists enable explicit colour goals and two FIFO spawns on levels 13, 19, 26
and 30. Both modes use the same board, initial gifts and exits. Each mode has
its own optimal route and timer.

Edit the authored layouts in `src/levels/generate.mjs` and run
`node src/levels/generate.mjs` with the project dependencies installed. The
generator solves and replays each mode before writing the 30 JSON files. The
runtime loads those files directly. `levels/example.json` is the ID 0 contract
fixture and still contains legacy commands.

The campaign gate checks board geometry, difficulty, timers and all 34
variants. Both the stored route and the solver route must reach `Won` in the
same move count, with a budget of 100,000 solver expansions per variant.
