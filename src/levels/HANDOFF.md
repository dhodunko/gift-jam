# Levels handoff

Import `getLevel(id)` from `src/levels/index.ts`. It returns a
detached level for integer IDs 1–30. Its `name` is a locale key. Campaign boards have at least two rows
and two columns and cannot be 2×2. Starting gifts cover 70–85% of playable
tiles on most levels. The untimed 3×3 tutorial uses 33.3% fill and two
rightward deliveries to the star conveyor. Level 2 teaches matching colours
in three straight drags. Level 3 uses 66.7% fill on a 3×3 board and takes
three deliveries, one with a turn. Levels 4–5 take 4–6 drags.
Decision #33 set each countdown to 65% of the original budget (9 seconds per
optimal move plus 10 seconds, with a 40-second minimum on levels 2–3), rounded
to whole seconds with a 22-second minimum for routes of at least three moves
and 14 seconds for shorter timed routes. Decision #46 keeps levels 1–5 as-is
and multiplies the rounded countdowns by 0.80 for levels 6–24, then by 0.78,
0.76, 0.74, 0.72 and 0.70 for levels 25–29. Level 30 also uses 0.70, giving it
the lowest seconds per optimal move among timed levels. The second pass
rounds to whole seconds and keeps at least 12 seconds or 1.3 seconds per
optimal move plus 4 seconds, whichever is higher.

Decision #13 allows a drag to follow a free path and turn corners. Starting
with level 6, the optimal route in every level needs at least one parking move.
Decision #16 introduces three-cell elbows at 6 and five-cell plus parcels
alongside holes at 13. Elbows need two exit lanes and plus parcels need three
because Core checks the entire span swept during departure. Split, L-shaped
and plus-shaped tables arrive at 21–23, and axis locks at 24. Peaks are at
10, 15, 20, 25 and 30.

Decision #34 removes twists from levels 13, 19, 26 and 30. Every level uses
its starting board and is won when all gifts are delivered.

Edit the authored layouts in `src/levels/generate.mjs` and run
`node src/levels/generate.mjs` with the project dependencies installed. The
generator solves and replays each level before writing `levels/level-01.json` through `levels/level-30.json`,
which the runtime loads directly. The generator writes title keys that the scene entry point resolves with `t()`. It also writes the per-level stats in
`src/levels/DENSITY.md`. The ID 0 contract fixture is `levels/example.json`.

The campaign gate checks board geometry, difficulty, timers and all 30
levels. Both the stored route and the solver route must reach `Won` in the
same move count, with a budget of 100,000 solver expansions per level.
