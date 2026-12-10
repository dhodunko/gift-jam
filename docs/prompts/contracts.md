# Contracts PR prompt for Lead (≈10:30–10:45)

In `src/shared` define the minimum every area codes against, plus ONE example:
- `LevelData` schema + `levels/example.json` (grid size, goals, move limit, seed, star thresholds).
- `Move` / command type the input produces.
- `GameState` snapshot readable by UI (moves left, score, goals progress, status).
- Events: `moveApplied`, `cleared` (or mechanic equivalent), `stateChanged`, `levelWon`, `levelLost`.
- How a scene mounts the core: `createGame(level, seed) -> { apply(move), state, on(event, cb) }`.
- Save shape for meta (`progress`, `coins`, `boosters`, `settings`).
Types only + the example JSON + a tiny test that the example parses. Keep it under ~120 lines.
After merge, open one starter Issue per area that references these types.
