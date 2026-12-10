# Core handoff

Import `createGame` and `solve` from `src/core/index.ts`. Both take the shared `LevelData` and use the same free movement, collision, conveyor, goal, and FIFO spawn rules.

## Scenes

- Create a fresh `Game` for each attempt. Read the initial render state via `state()` and send one signed unit direction with the number of whole `steps` dragged to `apply()` on release. An outward drag needs one step past a matching conveyor to deliver. Omit `steps` for legacy slide behavior. Zero or invalid counts produce a bump.
- Animate from `MoveApplied`. A bump has `blocked: true`, equal anchors, and no spawns. On delivery, `to` is the last board anchor and `exitId` identifies the conveyor. Animate departure before showing `spawned` gifts.
- Successful commands emit `MoveApplied`, then `Delivered` on delivery, then `StateChanged`, then `LevelWon` on victory. A playing-state bump emits `MoveApplied` alone. Terminal moves are silent. Subscribers receive detached payloads.
- Pass elapsed seconds via `tick()` while gameplay is active. Withhold ticks and commands while paused or hidden. Expiry emits `StateChanged` then `LevelLost`. Call `addTime(seconds)` after an approved time grant to revive a timed attempt or add time while playing. Untimed levels ignore timer commands.

## Levels

- `solve(level, maxNodes)` returns the shortest path in move count. BFS expands states FIFO, with gifts in ascending ID, directions left, right, up, down, and reachable step counts shortest to longest per direction. A delivery is the final step count in its direction. The solver ignores time and the stored `solution`.
- The initial state counts as one expansion when its children are explored. Each dequeued state whose children are explored consumes one unit. A winning child can finish the search during the last permitted expansion. An initially won board returns `[]` before spending budget. `null` means search exhaustion or budget failure. Positive fractional budgets round down and non-finite budgets yield `null` for a playing start.
- Replay each returned path through `createGame(level).apply()` and require `GameStatus.Won`.

## Verification

- `npm test` passed all 142 tests, including 32 Core tests and all 34 campaign replays. `npm run build` passed TypeScript and Vite.
- Verification ran offline on Node 22.19.0 in a temporary copy so Vite could write its cache.
- Level 23 has a nine-move free movement route. The legacy slide solver exhausted that board without finding a route.
