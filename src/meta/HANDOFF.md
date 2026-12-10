# Meta handoff

Import `createMeta` and the `Meta`, `SaveStore`, `ShopItem` and `ClearReward` types from `src/meta/index.ts`. The factory accepts a synchronous store. `state()` and `catalog()` return copies for display, and configuration lives in `src/meta/economy.json`.

## Save behavior

- `gift-jam/save/v1` contains the shared `SaveData` record. Loading reconciles valid stars and first-clear IDs, then unlocks the successor of the highest cleared level up to level 30. A valid higher unlock is preserved.
- `gift-jam/interstitial-prompt/v1` stores the last prompt's level and timestamp. `gift-jam/interstitial/v1` stores the last ad impression. Future-version records are preserved. If storage is unavailable or full, transactions still take effect in memory.
- Retry or level change starts fresh attempt state. An invalid or locked level ID clears the current attempt. The time-ad allowance, pending double reward and current transition belong to the attempt. Unclaimed double rewards expire on retry, level change or reload.

## Lead and Scenes

- Acquire `window.localStorage` inside a `try` block and pass a session store if acquisition fails. Create one Meta instance per application and pass it to `configureScenes`.
- Call `beginAttempt(levelId)` on start and retry, and call `clear(levelId)` on the authoritative win. Show its first-clear reward. For a completed double ad, call `finishAd("double", ...)` and refresh from `state()` after a successful callback.
- Apply `game.addTime(30)` once on the current game after `buyTime()` succeeds or `finishAd("time", ...)` reports success. Offer rewarded time after a loss on timed levels. Keep one active UI transaction and discard late or duplicate callbacks, including callbacks from a previous attempt at the same level.
- Call `offerInterstitial(levelId, Date.now())` when proceeding from a win and show the prompt only on success. The prompt starts its cooldown immediately, including when declined. On consent, call `beginInterstitial(levelId, Date.now())` before starting the countdown. A successful call records the impression immediately. Completion and early close both advance the flow.
- Pass shop IDs from `catalog()` to `purchase` with the confirmation outcome. Use `starterPackBought` and `noAds` to disable their corresponding offers. Purchase and rewarded-ad callbacks report the outcome once, synchronously, after state is updated.

## Verification

- On Node 22, `npm test` passed all 133 tests and `npm run build` passed with Phaser in its own chunk.
- Across nine 30-second wins starting at level 6, the prompt appeared on levels 6 and 12 for both consent and decline, including reloads. Browser interaction remains unverified.
