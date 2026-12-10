# Meta · progression, shop and ad rules

## Goal

Implement the offline economy and all mock transaction rules. One 60–90 minute task on `area/Meta/offline-economy`, one PR to main. Follow [common delivery rules](README.md).

## Owned folders

Only `src/meta/`, including JSON config/catalog, tests and HANDOFF.md.

## Public API

Export these shapes from `src/meta/index.ts`. Keep SaveData exactly as declared in shared. Shop ids are stable strings: coinsSmall, coinsLarge, starter, noAds. Ad placement strings are time, double, interstitial.

```ts
export interface SaveStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}
export interface ShopItem { id: string; label: string; coins: number }
export interface ClearReward { coins: number; stars: number; canDouble: boolean }
export interface Meta {
  state(): SaveData
  catalog(): ShopItem[]
  beginAttempt(levelId: number): void
  clear(levelId: number): ClearReward
  setSettings(music: boolean, sfx: boolean): void
  buyTime(): boolean
  purchase(id: string, confirmed: boolean, done: (granted: boolean) => void): void
  canAd(placement: string, levelId: number, nowMs: number): boolean
  beginInterstitial(levelId: number, nowMs: number): boolean
  finishAd(placement: string, levelId: number, nowMs: number, completed: boolean,
           done: (granted: boolean) => void): void
}
export function createMeta(store: SaveStore): Meta
```

## Consumes

Import only shared SaveData. Inject a two-method synchronous store and explicit milliseconds. Lead supplies browser storage. Tests use in-memory and throwing stores. Keep state and rules portable to C# with plain records, arrays and synchronous operations. Callbacks report results at the boundary. See [UI](ui.md) for confirmation/countdown lifecycle.

## Implementation plan

1. Load and save under `gift-jam/save/v1`. Start with 200 coins, level 1 unlocked, 31 star slots indexed by id (0 unused), no purchases, music/sfx on. Sanitize parsed fields individually, dedupe valid cleared ids, normalize stars and first-clear history consistently, clamp unlocks to 1–30 and preserve valid progress. Handle missing/malformed data, denied storage and full quota without crashing. Preserve an unknown future version on disk and use session state. Persist each committed mutation, return detached data.
2. Store initial values, awards, cost, time increment, pacing parameters and catalog in JSON. Use named Ukrainian offers, two distinct repeatable coin amounts (provisional 100 and 300), starter 500 once, permanent No Ads once. No real prices. Purchase only on positive confirmation, recognize only catalog ids, mark one-time ownership in the same save as credit. buyTime deducts exactly 100 on sufficient balance for an active attempt, returning true for the caller to apply +30 s. Rewarded time has its own once-per-attempt allowance.
3. beginAttempt starts a fresh retry/session for the selected unlocked level. clear on the current level unlocks min(id+1,30), grants exactly +50 coins and 1 star once and persists before returning. Replays/reloads earn zero. Double is a single opportunity attached to this first-clear result in this attempt. Completed rewarded adds exactly 50, no extra star. Reset eligibility on new attempt. A reload can forfeit an unclaimed bonus.
4. canAd(time) applies to the active uncleared attempt once (Scenes offers only after loss). canAd(double) requires that pending first-clear bonus. Interstitial only at a completed level's onward transition, id ≥6 and <30, consent required. Enforce BOTH ≥3 level ids since the last shown and ≥180000 ms elapsed. First eligible transition may show. Suppress this attempt's onward transition after any completed rewarded. No Ads suppresses only interstitials. Persist last shown id and time across reloads (small versioned companion storage record). After consent, beginInterstitial rechecks eligibility, records the id/time and consumes the transition before showing the countdown. Both early close and reload now count the impression. A declined confirmation consumes nothing.
5. finishAd handles the two rewarded placements only and rechecks eligibility and current attempt. An early close of rewarded grants nothing and preserves eligibility. Update eligibility/state before calling done synchronously exactly once. Mark an interstitial transition consumed after one showing. Scenes/UI must discard duplicate and stale callbacks. Do not store UI callbacks in saved state.

## Acceptance checks

- `npx vitest run src/meta` passes fresh/save round trip, partial/corrupt/future/denied storage, detached snapshots, retry/reload reward idempotence, level-30 cap, settings, exact/insufficient funds, each shop item, cancellation, unknown item and repeated one-time claims. Test both rewarded placements, cancellation, duplicate completion, retry reset and No Ads eligibility.
- Test interstitial transition boundaries at 5/6 and 30, both pacing conditions independently just below and at threshold, replay/reload, decline versus early-close impression, same-transition rewarded suppression, and No Ads. Test callbacks and final persisted balances. `npm test` and `npm run build` both exit 0.

## Lead requests

Inject storage safely (access to window.localStorage itself can throw), wire UI outcomes to Meta and apply Core.addTime only after a successful grant.

## Out of scope

Payment or ad SDKs, backend, analytics, tree progression, boosters and Phaser/DOM in Meta.
