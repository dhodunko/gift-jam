# Core · slide rules and solver

## Goal

Deliver one deterministic rules implementation for play and search. Use branch `area/Core/slide-and-solve` and one PR to main. Budget 60–90 minutes. Follow the common delivery rules in [README](README.md).

## Owned folders

Only `src/core/`, including colocated Vitest tests and HANDOFF.md.

## Public API

Export from `src/core/index.ts`, using the existing shared types verbatim.

```ts
export function createGame(level: LevelData): Game
export function solve(level: LevelData, maxNodes: number): Move[] | null
```

## Consumes

Only `src/shared/types.ts`. Use tiny inline LevelData fixtures. Plain synchronous TypeScript, integer geometry, no globals, Phaser, clocks or random choices. Callback registration implements the existing Game.on contract. Keep puzzle state separately copyable as data.

## Implementation plan

1. Treat '.' as playable, '#' as an obstacle and space, missing cells and out-of-bounds as outside. Keep input immutable. Use top-left rectangular footprints. A side/offset maps to an outer face by scanning inward from that side across outside spaces to the first board cell for each lane. Each exit lane must meet a playable cell, with all faces on the same line. Never scan through '#' or across a nearer island. Top/bottom offset counts x from left, left/right counts y from top. Reserve the half-open interval [offset, offset + width).
2. Accept one orthogonal unit direction compatible with the gift's axis. Repeatedly test the entire next footprint against terrain and other undelivered gifts. Before stepping across an outer face, deliver only if the entire leading edge is flush with one exit, contained in its span and matches its colour. Horizontal travel uses h as width, vertical uses w. Partial overlap, a foreign exit or a gap stops the slide at the last legal anchor. A flush gift can exit immediately. Report that last legal anchor in MoveResult.to even on delivery. Ignore the moving gift in collision checks.
3. A successful slide or delivery increments moves once. A rejected command returns blocked=true, exitId=-1 and no spawns. Use identical from/to for bumps (use {-1,-1} for unknown id). Emit MoveApplied even for a playing-state bump. Ignore commands in terminal states without emitting play events. On delivery mark the gift delivered. Track five remaining counts indexed by GiftColor. Without explicit goals, count every initial and queued gift. With goals, initialize only specified colours, decrement to a floor of zero. Win when all counters reach zero, even if surplus gifts remain.
4. After each successful move, if goals remain, place as many consecutive queued gifts as fit at their declared footprints. A blocked head waits until another successful move frees it. Never skip, duplicate, spawn on overlap or materialize queued gifts after victory. Return new gifts in MoveResult.spawned. Emit MoveApplied, then Delivered if applicable, StateChanged, then LevelWon on a winning transition. Emit detached snapshots/results so later commands or listeners cannot mutate the board.
5. Start at timeLimit. Zero means untimed. tick consumes finite positive seconds only while playing a timed level, clamps at zero, and emits StateChanged on visible timer changes and LevelLost once at zero. addTime accepts finite positive seconds on a timed playing or lost game, revives Lost to Playing, and emits StateChanged. Ignore it after a win. Scenes pauses by withholding ticks and commands. Never read wall time.
6. Implement bounded BFS or IDA* using the same transition function and ordering (gift id ascending, directions left/right/up/down). Ignore the timer and stored solution. Include live gift ids/positions, queue cursor and remaining counters in visited keys. Skip bumps. Return a replayable path, [] for an already won start, null on exhaustion or node cap. Count expanded nodes and record the convention in HANDOFF. Store parent links for BFS.

## Acceptance checks

- `npx vitest run src/core` passes slide-to-blocker, axis, foreign/partial/oversize exits, both width orientations, flush delivery, hole and split-gap collisions, inset outer face, blocked FIFO spawn then release, explicit and absent goals. Check event order, detached state, timed loss/revival, untimed ticks, repeated terminal commands and deterministic bounded search. Replay solver moves through Game.apply to Won and assert an impossible board returns null.
- `npm test` and `npm run build` both exit 0.

## Lead requests

Wire createGame into Scenes and rerun the Levels solver suite after merge. No dependency or shared edits needed.

## Out of scope

Level content, balance, rendering, input, save/reward rules and any change to the Game interface.
