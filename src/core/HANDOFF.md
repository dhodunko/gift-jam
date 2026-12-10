# Core handoff

Import `createGame` and `solve` from `src/core/index.ts`. Both take the shared `LevelData` and use the same slide, collision, conveyor, goal, and FIFO spawn rules.

## Scenes

- Create a fresh `Game` for each attempt. Read the initial render state via `state()` and send one signed unit command to `apply()` per drag.
- Animate from `MoveApplied`. A bump has `blocked: true`, equal anchors, and no spawns. On delivery, `to` is the last board anchor and `exitId` identifies the conveyor. Animate departure before showing `spawned` gifts.
- Successful commands emit `MoveApplied`, then `Delivered` on delivery, then `StateChanged`, then `LevelWon` on victory. A playing-state bump emits `MoveApplied` alone. Terminal moves are silent. Subscribers receive detached payloads.
- Pass elapsed seconds via `tick()` while gameplay is active. Withhold ticks and commands while paused or hidden. Expiry emits `StateChanged` then `LevelLost`. Call `addTime(seconds)` after an approved time grant to revive a timed attempt or add time while playing. Untimed levels ignore timer commands.

## Levels

- `solve(level, maxNodes)` returns the shortest path in move count. BFS expands states FIFO, with gifts in ascending ID and commands ordered left, right, up, down. It ignores time and the stored `solution`.
- The initial state counts as one expansion when its children are explored. Each dequeued state whose children are explored consumes one unit. A winning child can finish the search during the last permitted expansion. An initially won board returns `[]` before spending budget. `null` means search exhaustion or budget failure. Positive fractional budgets round down and non-finite budgets yield `null` for a playing start.
- Replay each returned path through `createGame(level).apply()` and require `GameStatus.Won`. Lead should wire `createGame` into Scenes, then rerun the Levels solver suite with every enabled variant. The shared contracts and dependencies already cover Core.

## Verification

- `npx --no-install vitest run src/core` passed 23 tests. `npm test` passed all 25 tests. `npm run build` passed TypeScript and Vite.
- Verification ran offline on Node 23.5.0 in a temporary copy with the same sources and installed dependencies. The worktree links to a shared `node_modules` where the sandbox blocks Vite's temporary writes. Node 22 was unavailable locally.
- Scenes integration and campaign replay are pending on the merged revision.
