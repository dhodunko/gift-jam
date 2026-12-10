# Levels handoff

## Runtime

Import `getLevel(id, enableTwist = false)` from `src/levels/index.ts`. It synchronously
loads one of 30 static JSON boards and returns a detached `LevelData`. Non-integer
IDs and IDs outside 1–30 throw `RangeError`. Level 1 has one delivery and no timer.
Levels 2–30 have positive timers. `levels/example.json` remains the ID 0 contract fixture.

Decision #10 enables explicit colour goals and FIFO spawn queues on levels 13, 19, 26
and 30. The initial gifts, conveyors, terrain and timer are identical in both modes.
Each JSON `solution` contains an authored base route. Enabled variants on those four
levels omit it because their queues require additional moves. The runtime imports only
the campaign JSON and shared types.

## Authoring

Edit the layouts in `src/levels/generate.mjs` and run `node src/levels/generate.mjs`
from the repository root. The generated files are `levels/level-01.json` through
`levels/level-30.json`. Rows retain significant spaces for cutouts and island gaps.
`validateLevel` in `src/levels/validate.ts` checks content for the test suite.

The campaign introduces turns and clearing paths in 1–5, larger footprints in 6–12,
holes and inset or narrow belts in 13–20, and split, L-shaped, plus-shaped and axis-locked
boards in 21–27. Levels 28–30 combine those mechanics with a shorter level 29 before
the finale.

## Verification

- Node 22.19.0. Two generator runs produced byte-identical output across all 30 files.
  Geometry was also checked for uniqueness after ignoring colour, gift order and reflections.
- On the merged Core and Meta revision, `npm test` passed all 120 tests with zero
  skips. The real Core solver found paths for all 30 base boards and four twists
  within 100,000 nodes each. All 34 solver paths and all 30 authored base paths
  replayed to Won. Base paths took 1–8 moves. The twists took 6, 7, 7 and 10
  moves on levels 13, 19, 26 and 30 respectively.
- `npm run build` exited 0. Both npm commands ran in an offline temporary copy
  of the worktree and its installed dependencies so Vite could write its cache.

## Lead integration

- Pass the Decision #10 flag into `getLevel` from Scenes composition. Keep it off
  pending the vote.
- Verify the tutorial hint, narrow and inset conveyors, split-board gaps and level 30
  final transition on device. This handoff covers content and Core replay evidence.
