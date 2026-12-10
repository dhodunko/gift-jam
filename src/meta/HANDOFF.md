# Meta handoff

Import `createMeta` and the types below from `src/meta/index.ts`. The factory returns `MenuMeta`, which extends the existing `Meta` scene port. Give the production menu a `MenuMeta` port when wiring it. The existing Scenes fixture implements the smaller `Meta` contract.

## Menu API

```ts
createMeta(store: SaveStore, nowMs?: () => number): MenuMeta
state(): MetaSaveData
markComicSeen(): void
currentLevel(): number | null
canPlay(): boolean
maxLives(): number
beginAttempt(levelId: number): number | null
finalizeLoss(attemptId: number): boolean
offerLossInterstitial(levelId: number, nowMs: number): boolean
beginLossInterstitial(attemptId: number, nowMs: number): boolean
clear(levelId: number, rating?: number): MenuClearReward
getStars(levelId: number): number
setStars(levelId: number, stars: number): void
decoration(): DecorationProgress
canPlaceDecoration(): boolean
placeDecoration(): number | null
difficulty(levelId: number): LevelDifficulty | null
catalog(): MenuShopItem[]
buyLives(): CoinPurchaseResult
buyTimeStock(): CoinPurchaseResult
useTimeStock(attemptId: number): number
setSettings(music: boolean, sfx: boolean, reduceMotion?: boolean): void
setReduceMotion(reduceMotion: boolean): void
setLocale(locale: Locale): void
profile(): Profile
setProfile(name: string, avatarIndex: number): boolean
leaderboard(): Leaderboard
wheelPrizes(): WheelPrize[]
wheelState(): WheelState
spin(rng: () => number): number | null
finishSpin(spinId: number): boolean
getDailyReward(): DailyReward
claimDailyReward(): Reward | null
getMilestoneProgress(): MilestoneProgress
claimMilestone(rng?: () => number): MilestoneReward | null
getBoosters(): BoosterInventory
useBooster(kind: BoosterKind): boolean
grantBooster(kind: BoosterKind, n: number): void
```

- Use `currentLevel()` for the menu's Play button and for picking the next level after a win. A null ID means the campaign is complete. `canPlay()` requires an unfinished campaign and at least one life. `beginAttempt` returns a session attempt ID on start or retry. Pass it to `finalizeLoss` once the player declines all continues, before opening another attempt. A failed or declined continue offer by itself leaves lives intact. Keep the supplied attempt ID with its scene. The legacy game entry point still accepts previously unlocked levels for the current map.
- `clear` returns `{ coins, stars, canDouble, decorationPoints }`. Use the reward to animate the points on return to the menu. `decoration()` returns `{ points, stage, pendingStage, progressToNext: { have, need }, completedLabel }`. Render the placed `stage` and call `placeDecoration()` on player input when `canPlaceDecoration()` is true. It saves and returns one newly placed stage, or null when the player has insufficient points. Banked points carry forward. Stage 4 completes the tree and furniture continues at five points per stage. At stage 8, `completedLabel` reports tree completion in the active locale and progress is 0/0. Difficulty returns `{ difficulty, label, symbol }` or null for an invalid level.
- Catalog rows contain `{ id, label, coins, costCoins, purchased }`. `coins` is the pack reward. A null `costCoins` denotes a mock offer. No Ads exposes ownership through both `purchased` and `state().noAds`. After confirmation, call `buyLives()` for a full refill or `buyTimeStock()` for one stored use. Both return `CoinPurchaseResult` with values `purchased`, `insufficient_balance` and `full`. Make each confirmation callback single-use. The legacy `purchase` callback also accepts IDs `lives` and `time` and returns a boolean.
- On a timed level, apply the seconds returned by `useTimeStock(attemptId)` to Core when positive. A zero return consumes nothing. Stock, legacy `buyTime()`, and a successful rewarded time ad share one grant per attempt. `buyTime()` charges coins immediately for the current attempt. A canceled or failed ad leaves the allowance available. Keep one active UI transaction and discard callbacks from past attempts, including retries of the same level.
- `setSettings` preserves the existing reduce-motion choice when the third argument is omitted. Read it from `state().settings.reduceMotion`. The locale is stored in `state().settings.locale`. Legacy saves migrate to null so they follow the browser until the player chooses a language. `profile()` returns `{ name, avatarIndex, stars, levelsCleared, totalLevels, currentLevelId, gameCompleted }`. Profile edits require a nonblank name and an avatar index configured in `menu.json`. Display the demo `leaderboard().label` above `rows`, which contain `{ rank, name, avatarIndex, stars, levelsCleared, isPlayer }`. Rows sort by stars, then cleared levels, with config order followed by the player for ties.
- Use `wheelPrizes()` for the eight clockwise segments starting at twelve o’clock. Even indices grant coins and odd indices grant lives. Each segment has `{ coins, lives, weight }`. Call `spin(rng)` with a uniform sample function returning values in [0, 1). The returned zero-based index identifies the prize. Null means the spin was blocked or the sample was invalid. On acceptance, Meta saves the reward and UTC daily usage together before returning. Animate to the index, then call `finishSpin(spinId)` on completion or dismissal. Obtain `spinId` from `wheelState()`, which exposes `{ spinning, spinsLeft, spinId, prizeIndex }`. Finishing releases the animation lock. Reload clears the animation state and preserves the granted reward and usage limit.
- `getDailyReward()` returns `{ day, canClaim, nextClaimAt, reward }`. `day` is 1–7 and stays on the claimed day until local midnight. `nextClaimAt` is the next eligible local midnight in epoch milliseconds when a prior claim blocks the current date. It is null when the reward is available or no eligible time can be calculated. An unclaimed calendar day or the end of day 7 starts the next claim at day 1. The `nowMs` clock passed to `createMeta` drives eligibility.
- `getMilestoneProgress()` returns `{ cleared, nextMilestone, into, span, claimable, claimedCount }`. `cleared` counts distinct completed campaign levels. `nextMilestone` is the earliest unclaimed threshold (15 or 30), or null after both claims. `into` is progress toward that threshold, capped at `span` (15), and is zero after both claims. A single call to `claimMilestone()` claims one earned threshold.
- Daily claims return `{ coins, lives, timeStock }`. Milestone claims return `{ coins, booster, boosterCount }` after saving the selected prize and claim progress together. An optional RNG supplies a uniform sample in [0, 1). Coins have weight 40 and each unlocked booster has weight 20. An ineligible claim returns null.
- A valid attempt at or beyond a booster's configured level unlocks it and credits the starter stock once. Read `state().boostersUnlocked` before and after `beginAttempt` for unlock feedback. `getBoosters()` returns a detached inventory. Spending requires positive stock. Scenes check unlock flags before exposing controls. Grants change stock independently of unlock flags.

## Existing save and ads

- `state().comicSeen` defaults to false for fresh and legacy saves. Call `markComicSeen()` after the first comic is finished or skipped. Replays leave the flag unchanged.
- `getStars` returns the best timed rating for a level, or 0 when none has been recorded, including legacy saves. `setStars` saves only improvements from 1 to 3. `bestStars` is separate from first-clear stars used by progression, the profile, and the leaderboard.
- `gift-jam/save/v1` reconciles stars and first-clear IDs, derives missing historical decoration points and campaign completion, and fills missing menu fields. The decoration migration saves `earnedDecorationPoints` and `placedDecorationStage` on load. Legacy saves without a placed stage retain the tree previously shown for their point total. Points above the placed stage remain available for placement. The cheat panel writes both current decoration fields directly. Meta still accepts the previous cheat panel's `decorationPoints` override in migrated records. Future-version records are preserved.
- Acquire browser storage in a try block and supply a session store if acquisition fails. Use one Meta instance per application. Denied or full storage leaves transaction results in memory. Attempt IDs and wheel animation IDs are local to that instance. Concurrent tabs have independent in-memory state.
- Older v1 saves start the daily calendar at day 1 and keep all historical clears toward unclaimed milestones. The daily reset cheat clears claim history. The milestone add cheat marks up to 15 additional levels cleared. The milestone reset cheat clears milestone claims for replay. Resetting claim history preserves balances already awarded.
- For ads, use `canAd(placement: string, levelId: number, nowMs: number): boolean` and `finishAd(placement: string, levelId: number, nowMs: number, completed: boolean, done: (granted: boolean) => void): void`. A completed first-clear double ad grants additional coins. Unclaimed double rewards expire on retry, level change or reload.
- On a win transition, call `offerInterstitial(levelId, nowMs)` and then `beginInterstitial(levelId, nowMs)` to start the countdown automatically. On retry or menu from a loss, call `offerLossInterstitial(levelId, nowMs)` before `finalizeLoss(attemptId)`. If offered, call `beginLossInterstitial(attemptId, nowMs)` immediately after finalizing and start the countdown. Navigate on completion, early close or ineligibility.
- Both placements apply from level 7 through the penultimate campaign level. A completed rewarded ad on the attempt or No Ads blocks the interstitial. Paid and stored time leave it eligible.
- Wins and finalized losses in range count once, including finishes blocked by rewarded ads or cooldown. With empty history the second finish can show. After a showing, reset the counter and wait for two missed finishes before trying on a subsequent finish. The persisted counter caps at two. At least 120,000 ms must pass after the most recent impression or prompt. Both v1 history keys are retained, missing counts start at zero, and future timestamps are clamped on load.
- `purchase(id: string, confirmed: boolean, done: (granted: boolean) => void): void` and ad callbacks complete synchronously after updating state. `buyTime(): boolean` remains available to the existing Game scene.

The prototype uses a 100-coin full refill with five max lives, no regeneration, and one free spin per UTC day. Refill and wheel balance are in `economy.json`. The leaderboard and purchases use local demo data and mock transactions.
