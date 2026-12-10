# UI · workshop popups

## Goal

Deliver the Ukrainian Phaser popup layer for the complete play loop. Branch `area/UI/workshop-popups`, one PR to main, 60–90 minutes. Follow the [common delivery rules](README.md).

## Owned folders

Only `src/ui/`, including HANDOFF.md and any local fixtures or tests.

## Public API

Export named functions and structural types from `src/ui/index.ts`. Every function returns a handle. close() releases resources silently and is idempotent. Each user action closes its popup before invoking its callback, except immediate settings toggles and the tutorial hint.

```ts
type S = Phaser.Scene
type Act = () => void
export interface Popup { close(): void }
export interface ShopItem { id: string; label: string; coins: number }
export function showWin(s: S, coins: number, canDouble: boolean, next: Act, double: Act): Popup
export function showLose(s: S, canReward: boolean, retry: Act, reward: Act, exit: Act): Popup
export function showPause(s: S, resume: Act, restart: Act, menu: Act): Popup
export function showSettings(s: S, music: boolean, sfx: boolean, change: (music: boolean, sfx: boolean) => void, back: Act): Popup
export function showShop(s: S, coins: number, items: ShopItem[], owned: string[], select: (id: string) => void, back: Act): Popup
export function showAdConfirm(s: S, placement: string, accept: Act, cancel: Act): Popup
export function showFakeAd(s: S, done: (completed: boolean) => void): Popup
export function showPurchaseConfirm(s: S, label: string, accept: Act, cancel: Act): Popup
export function showTutorial(s: S, hint: string, anchor?: () => { x: number; y: number }, swatch?: string): Popup
export function showComingSoon(s: S, back: Act): Popup
export function showFinal(s: S, stars: number, menu: Act): Popup
```

## Consumes

Installed Phaser, primitive arguments and callbacks. Declare ShopItem locally. A caller supplies initial state and handles every gameplay, audio, save, ad or shop mutation. Use local mock callbacks and arrays for preview. Optional atlas frames follow [Art](art.md), with a Graphics fallback for every image.

## Implementation plan

1. Build a small scene-local modal with a dim interactive backdrop, legible text, focus on the primary button, and ≥44 logical px tap targets on the 390×844 canvas. Consume pointer events behind modals. Caller also gates game input/ticks. Preserve scene clock and popup interactivity during gameplay pause. Release objects, listeners and delayed calls on close and scene shutdown. Disable action buttons on first activation.
2. Win shows earned coins, next and optional «Подвоїти нагороду». Lose offers «Спробувати ще», optional «+30 с за рекламу» and exit. Pause offers resume/restart/menu. Settings applies each music/sfx toggle immediately. Shop shows balance, both coin packs, starter and No Ads. Disable owned ids. Show the selected offer and exact text «Симуляція — кошти не списуються» on purchase confirmation. Also accept a caller-supplied time-purchase label.
3. Explain the ad placement in Ukrainian before opt-in. After acceptance show a three-second visible countdown using scene time, paused while hidden, an early close returning false, and completion returning true once. No callbacks from programmatic teardown. Permit the caller to reopen the prior popup with refreshed data on cancel/completion.
4. Tutorial is a nonblocking hint over level 1. Leave the actual board draggable and let Scenes close it on real progress. Add «Сезони Санти» teaser with «Вже зовсім скоро» and a final workshop celebration after 30 with star total and menu action. No other LiveOps screens.
5. Exercise functions through a temporary local preview in the owned folder if main still only registers Boot. Use simple text/shapes when atlas absent. Keep components inside the shared FX and draw budget. Never place a continuous particle loop in a popup.

## Acceptance checks

- `npm test` and `npm run build` exit 0. With `npm run dev`, open the preview or integrated game at 390×844. Verify each action invokes the expected callback once on rapid taps, backdrop blocks the board, tutorial permits dragging, toggles retain supplied state, and text fits. Verify early-close/full/hidden countdown and scene restart cleanup. Record which interactions were exercised.
- Remove temporary preview entry points before opening the PR. Include popup lifecycle and callback examples in HANDOFF.md.

## Lead requests

Pass the exported functions to Scenes at composition. Leave shared code, main, package configuration and CI to Lead.

## Out of scope

Persistence, pricing or ad eligibility decisions, Core commands, gameplay HUD, external fonts and real transactions.
