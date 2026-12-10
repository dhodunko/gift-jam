# Levels · 30 playable puzzles

## Goal

Deliver the campaign, reproducible local generation and executable proof of solvability. Branch `area/Levels/campaign`, one PR to main, 60–90 minutes. Apply the common rules in [README](README.md).

## Owned folders

Only `src/levels/` (including generator, tests and HANDOFF.md) and `levels/*.json`. Preserve levels/example.json as the contract fixture with id 0. Ship level-01.json through level-30.json.

## Public API

From `src/levels/index.ts`, export plain synchronous TypeScript using static JSON imports and the existing LevelData.

```ts
export function getLevel(id: number, enableTwist?: boolean): LevelData
```

Return a detached copy. Throw RangeError outside integer ids 1–30. Default enableTwist to false. Omit goals, spawns and any twist-specific solution when false. Keep colour, symbol, geometry and ids stable in either mode.

## Consumes

Author against `src/shared/types.ts`. See [Core](core.md) for the exit-face convention and FIFO spawning. The only cross-area import is the test-only Core solver when present. Runtime ships neither solver nor generator.

## Implementation plan

1. Write `src/levels/generate.mjs`, runnable with Node 22 from the repo root, using small authored layouts/recipes. Write deterministic, formatted JSON with explicit placements. Fix a seed for any variation. Keep runtime code framework-free, synchronous and portable. Give puzzles Ukrainian names. A changed palette or mirrored copy alone does not make a new puzzle.
2. Teach drag and colour on 1 (one obvious delivery, timeLimit=0), matching and clearing paths on 2–5. Set positive timers on 2–30. In 6–12 introduce larger footprints and move dependencies. Introduce interior holes, cut corners and narrow exits in 13–20. In 21–27 include a split layout, L shape, plus shape and axis-locked gifts. In 28–30 recombine learned mechanics. Alternate demanding puzzles with relief. Use '#' for fixed obstacles, spaces for the exterior and between islands. Retain significant spaces in JSON.
3. On selected ids ≥13 author optional goals and ordered spawns. Both the basic board and enabled variant must win independently. For simple verification use small dependency chains, few active gifts and short queues. Never require an ad or purchase.
4. Validate ids, equal-width rows, symbols, positive dimensions, integer coordinates, legal initial footprints and no overlaps, unique ids including spawns, valid axes and colours, positive goal counts and legal spawn terrain. Validate each exit has width 1 or 2 and one contiguous exposed face per Core's rule. Validate curve milestones and detached flag behavior without Core.
5. In a colocated Vitest file use a statically discoverable optional module, e.g. `import.meta.glob<typeof importShape>('../core/index.ts')` where importShape is a locally declared value typed with createGame and solve signatures from the Core spec. Presence of the exact path sets coreReady. Only solver tests use `it.skipIf(!coreReady)`; load via the glob inside the test. Never catch import/runtime errors to skip. This Vite-only lookup belongs in tests. For both modes on each applicable id, call solve(level, 100000), replay every move on a fresh Game and require Won. Report id, mode and path length. If a solution field is supplied, replay that too. Keep a failure or cap visible and fix the puzzle or escalate a measured search issue. A skip supplies no solver evidence.

## Acceptance checks

- `node src/levels/generate.mjs` run twice yields the same 30 files byte-for-byte. `npx vitest run src/levels` passes content checks. Before Core lands, explicitly report solver skips. With Core present, all 30 default boards and all enabled variants have replay evidence, zero skips.
- `npm test` and `npm run build` exit 0. Record which solver checks actually ran in the PR. Submit later balance changes as one exact-value proposal for owner approval.

## Lead requests

Rerun the full solver suite once Core is present. Pass the Decision #10 flag from composition. Default off pending vote.

## Out of scope

Vendoring Core, writing a second solver, changing the example, adjusting shared schema, or generating levels at runtime.
