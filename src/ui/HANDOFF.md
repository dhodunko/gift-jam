# UI handoff

Once Scenes exports `configureScenes`, pass the popup namespace from `src/ui/index.ts` as its `ui` dependency. The barrel exports `Popup`, `ShopItem`, and these functions.

| Function | Caller inputs and actions |
| --- | --- |
| `showWin` | Earned coins, double eligibility, next, double, then optional decoration points, earned stars, reduce motion, and previous coins for the count-up |
| `showLose` | Rewarded time eligibility, retry, reward, menu exit, optional stored-time action, and optional reduce motion. Retry and menu exit run only after confirmation. The handle closes the current lose or confirmation dialog. |
| `showPause` | Resume, restart, and menu |
| `showSettings` | Current music and SFX flags, immediate change callback, back, and an optional reduce-motion flag |
| `showShop` | Balance, Meta catalog, owned item IDs, selected ID callback, and back |
| `showAdConfirm` | Placement (`time` or `interstitial`), accept, and cancel |
| `showFakeAd` | Completion callback receiving `true` after three visible seconds or `false` on early close |
| `showPurchaseConfirm` | Localized offer label, accept, cancel, and optional numeric coin cost. Mock shop offers can omit the cost. |
| `showTimePurchase` | Current coin balance, price, accept, and cancel for adding 30 seconds during play |
| `showTutorial` | Localized hint and an optional anchor callback returning the gift center X and board assembly top Y in scene coordinates, followed by an optional gift-colour swatch in CSS hex. Close its handle on the first successful move. |
| `showComingSoon` | Back from the Santa seasons teaser |
| `showFinal` | Total stars and menu |

## Scene integration

Keep one active modal per scene. Each action closes its modal before it invokes the callback. Settings toggles stay open, redraw immediately, and pass both flags to the callback. Language selection loads and saves the choice, invokes back, and restarts the settings scene. `Popup.close()` and scene shutdown both tear down silently. The tutorial hint accepts no input. The modal backdrop intercepts Phaser pointer events, and keyboard users can move focus with Tab and activate with Enter or Space.

Keep the owning scene and its clock running while gameplay is paused. Gate board commands and gameplay ticks in Scenes and clear active drags when opening a modal. The ad uses a scene timer that pauses on tab hide and window blur. Apply grants in Scenes through Meta and Core, validate callbacks against the current attempt, and reopen the previous popup with fresh state after an ad or purchase. Pass `meta.catalog()` directly to the shop. Build the owned ID list from `meta.state().starterPackBought` (`starter`) and `meta.state().noAds` (`noAds`). The art is optional for UI. If the `workshop-v2` atlas is loaded, the balance and celebration badges can use its `coin` and `star` frames.

Main Menu uses `menuPopups.ts` for the profile, priced shop and wheel with the menu atlas. Pass the saved reduce-motion flag after the shop status message. The shop ranks coin packs by coins per USD cent and clips the scrollable list. Menu owns the Meta transaction callbacks. Meta grants the wheel reward when the spin is accepted. The wheel calls its finish callback after the animation or during teardown so Menu can release the spin lock.

Shared lists use `ScrollArea` in `scroll.ts`. Bind interactive rows through `bind` so a drag cancels their pending tap. Pass the current reduced-motion setting as a getter and call `destroy` when closing a popup. `showModal` scrolls overflowing actions and accepts `scrollContent` for custom content that should move along with them.

The main menu opens `showDailyReward` with a Meta state getter and guarded claim, rollover and close callbacks. The popup uses the economy schedule for the seven day cards and refreshes the countdown while open. Menu applies the claim, updates the wallet and plays the reward feedback.

Decision #21 uses `dialogButtons.ts` for modal buttons. Pass an explicit `tone` when visual intent differs from the default positive primary and neutral secondary actions. `primary` still sets initial keyboard focus. Menu and the debug map queue the dialog atlas only when both public files are present and the atlas is uncached. WebGL uses atlas nine-slices at half scale with 32/32/32/40 texture-pixel slice margins. Canvas and missing button frames use drawn backgrounds. Corner and mascot frames appear when available.

```ts
modal = ui.showAdConfirm(this, "time", () => {
  modal = ui.showFakeAd(this, (completed) => {
    finishTimeAdForCurrentAttempt(completed);
  });
}, reopenLossWithCurrentState);

modal = ui.showSettings(this, settings.music, settings.sfx, (music, sfx) => {
  meta.setSettings(music, sfx);
  applyAudioSettings(music, sfx);
}, reopenMenu);
```

## Verification

- `npm test` exited 0 with 43 tests passing. `npm run build` exited 0 and emitted the separate Phaser chunk. Both ran on an isolated local copy using Node 23.5.0 because the worktree's shared dependency cache was outside the writable sandbox. The build type-checked UI and bundled the Boot entry that is currently registered.
- A temporary 390×844 Phaser Canvas preview ran with native Canvas and simulated input and visibility in Node. It exercised every popup, rapid pointer taps, keyboard activation, the modal backdrop, tutorial dragging, initial settings and both toggles, shop selection and owned items, ad placement copy, early close and full completion, hide/blur and resume, silent ad teardown and scene restart, purchase confirmation and cancellation, and the final star count. Shop and final renders were visually checked. No preview entry remains in the worktree.
- The review reran the Canvas preview with the real Meta catalog. It checked a draggable board under a modal with a scrolled camera, restoration of the scene input setting, opening an ad while blurred, and direct scene removal during an ad.
- Browser and phone smoke, the loaded atlas, and the real Meta/Core callback paths remain to be verified after composition. The sandbox blocked the local Vite server and browser launch.

Lead owns scene composition in `src/main.ts`. After wiring the real ports, run the portrait browser smoke and confirm touch input, audio settings, the ad grant flows, and the purchase return path.
