# Meta handoff

Import `createMeta` and the `Meta`, `SaveStore`, `ShopItem` and `ClearReward` types from `src/meta/index.ts`. The factory accepts a synchronous store. `state()` and `catalog()` return copies for display, and configuration lives in `src/meta/economy.json`.

## Save behavior

- `gift-jam/save/v1` contains the shared `SaveData` record. Loading reconciles valid stars and first-clear IDs, then unlocks the successor of the highest cleared level up to level 30. A valid higher unlock is preserved.
- `gift-jam/interstitial/v1` stores the last shown level and timestamp. Future-version records are preserved. If storage is unavailable or full, transactions still take effect in memory.
- Retry or level change starts fresh attempt state. An invalid or locked level ID clears the current attempt. The time-ad allowance, pending double reward and current transition belong to the attempt. Unclaimed double rewards expire on retry, level change or reload.

## Lead and Scenes

- Acquire `window.localStorage` inside a `try` block and pass a session store if acquisition fails. Create one Meta instance per application and pass it to `configureScenes`.
- Call `beginAttempt(levelId)` on start and retry, and call `clear(levelId)` on the authoritative win. Show its first-clear reward. For a completed double ad, call `finishAd("double", ...)` and refresh from `state()` after a successful callback.
- Apply `game.addTime(30)` once on the current game after `buyTime()` succeeds or `finishAd("time", ...)` reports success. Offer rewarded time after a loss on timed levels. Keep one active UI transaction and discard late or duplicate callbacks, including callbacks from a previous attempt at the same level.
- Check `canAd("interstitial", levelId, Date.now())` when proceeding from a win. On consent, call `beginInterstitial(levelId, Date.now())` before starting the countdown. A successful call records the impression immediately. Completion and early close both advance the flow. Declining skips `beginInterstitial` entirely.
- Pass shop IDs from `catalog()` to `purchase` with the confirmation outcome. Use `starterPackBought` and `noAds` to disable their corresponding offers. Purchase and rewarded-ad callbacks report the outcome once, synchronously, after state is updated.

## Verification

- `npx --offline vitest run src/meta` passed 18 tests.
- `npm test` passed 20 tests. `npm run build` passed with Phaser in its own chunk.
- Commands passed on installed Node 23.5.0 in a temporary copy of the worktree with local copies of the installed dependencies. Vite could not write to the worktree's symlinked `node_modules` under the sandbox.
- The worktree entry point currently registers Boot only. Lead needs to exercise storage fallback, grant handling and ad cancellation in the integrated UI.
