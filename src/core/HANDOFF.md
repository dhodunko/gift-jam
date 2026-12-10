# Core handoff

Import `createGame`, `Board` and `solve` from `src/core/index.ts`. They share the
collision and conveyor rules. A level is won when every board gift is
delivered. Legacy twist data is ignored.

## Scenes

- Create a fresh game for each attempt. For drag preview, use a level-scoped
  `Board.reachable(state, giftId)`. It returns detached anchors in BFS order,
  starting with the current anchor. Each anchor lists its matching exits.
- Send `{ giftId, to: { x, y } }` to park on a whole-cell anchor. To leave through
  a matching exit at that anchor, add `deliver: true` and the signed unit
  `dx`/`dy` of the exit. Deliver without `to` selects the first reachable
  matching exit. Direction and step commands still support legacy replays.
- `GiftDef.cells` holds occupied offsets within the bounding box for a shaped
  gift. Without offsets, the footprint is a solid rectangle.
- Successful commands emit `MoveApplied`, then `Delivered` on delivery,
  `StateChanged`, and `LevelWon` on victory. A bump emits `MoveApplied` alone
  and does not count. Terminal moves are silent. On delivery, `to` is the last
  board anchor.
- Pass elapsed seconds to `tick()` during active gameplay. Withhold ticks and
  commands while paused or hidden. Expiry emits `StateChanged` then `LevelLost`.
  `addTime(seconds)` revives or extends a timed attempt after an approved grant.
- `starsForClear(levelTime, timeLeft)` in `stars.ts` rates against the original
  level time using the remaining clock, including time grants. Untimed clears
  earn three stars. `starsForTime(usedFraction)` applies the rating thresholds.

## Levels

- `solve(level, maxNodes)` runs deterministic breadth-first search for the
  fewest drags, taking an available
  delivery before parking moves, since removing that gift only opens space.
- The cap counts expanded states, including the start. A winning child can
  finish during the last permitted expansion. An already-won start returns
  `[]`. `null` means exhaustion or a node cap that prevented a solution.
- Replay each returned path through `createGame(level).apply()` and require
  `GameStatus.Won`.

## Booster removals

- `giftsOfColor(state, color)` returns the IDs of visible gifts of that colour.
- `game.removeGifts(ids)` clears the selected gifts together and updates the remaining counts. The returned IDs drive the scene transition. Core publishes the normal state and terminal events. The drag count stays unchanged.
- After the first removal, Core checks for a legal drag following each board change. A loss from a stuck board sets `game.isDeadlocked()` and adding time cannot revive it.
- The solver skips cleared gifts. Use `solveFrom(board, puzzleState, maxNodes)` to search from the current board snapshot.
