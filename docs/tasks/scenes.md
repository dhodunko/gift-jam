# Scenes · playable workshop loop

## Goal

Make Boot → Menu → LevelMap → Game playable by touch and mouse, with Ukrainian HUD, responsive movement and visible delivery feedback. Branch `area/Scenes/play-loop`, one PR to main, 60–90 minutes. Follow [common delivery rules](README.md).

## Owned folders

Only `src/scenes/`. Preserve the existing named BootScene export and file. Put local ports, temporary fixture implementations and HANDOFF.md here.

## Public API

Export scene classes from matching files and re-export them plus the following composition API from `src/scenes/index.ts`.

```ts
export class BootScene extends Phaser.Scene {}     // key Boot; preload lives here
export class MenuScene extends Phaser.Scene {}     // key Menu
export class LevelMapScene extends Phaser.Scene {} // key LevelMap
export class GameScene extends Phaser.Scene {}     // key Game; init({ levelId })
export interface ScenePorts {
  createGame(level: LevelData): Game
  getLevel(id: number): LevelData
  meta: Meta
  ui: PopupFunctions
  atlasAvailable: boolean
}
export function configureScenes(ports: ScenePorts): void
```

## Consumes

Shared types including Game, MoveResult, GameState, GameEvent and GiftColor. In scenes/ports.ts declare local structural Meta, ShopItem, ClearReward and PopupFunctions types with the **exact methods/parameters/returns** in the public API blocks of [Meta](meta.md) and [UI](ui.md). PopupFunctions has one property per exported show function. No imports of those modules in this PR. [Art](art.md) defines the complete atlas/theme contract. Lead injects real implementations via configureScenes before constructing Phaser.Game.

## Implementation plan

1. Start with local defaults: a tiny LevelData fixture, a Game implementing all five interface methods with one slide/delivery and a timed loss, session-only Meta fixture and simple actionable Phaser text controls matching popup callbacks. Keep stubs isolated for removal. In independent main only Boot is registered. For local exercise, Boot can add missing scene keys once using scene manager registration before starting Menu; guard against duplicates when Lead supplies the full list.
2. Boot displays loading progress and __BUILD__. If atlasAvailable, load workshop.png/json and theme.json under `import.meta.env.BASE_URL + 'assets/'`. Default false while assets are absent. Check frame existence before drawing; generate reusable Graphics textures for missing frames, retaining gift and conveyor colours, ribbon, bow and chevrons. Menu has play/settings/shop. Map shows 30 accessible level buttons across pages, locked state, stars, and the Santa seasons teaser. Open Game with { levelId }, create a fresh Game and call beginAttempt on every start/retry.
3. Fit board/HUD in the existing 390×844 logical viewport with margin for edge conveyors/elves. Render '.' table, '#' blocked, spaces transparent. Locate outer faces using [Core step 1](core.md); orient up-facing belts by side. Show one elf per belt, sleigh, and one mascot chosen reproducibly per level id. Render gifts at full footprint and mark axis locks. HUD shows level, rounded-up timer (untimed indicator on 1), sum of remaining, pause and +30 s purchase on timed levels. Open purchase confirm with the 100-coin cost; buyTime then game.addTime(30) only on success. Provide insufficient-funds feedback.
4. Capture one pointer id and gift on down, highlight it and matching belts. At ≥12 logical px choose dominant axis (horizontal on tie), lock it, send exactly one signed unit Move, release capture on up/out/cancel/blur. Block commands during tweens, modals, hidden state and terminal status. Subscribe once per Game. Drive animation from MoveApplied only, never animate again from the apply return. Tween to result.to, bump/shake on blocked, use exitId for departure and spark burst/glow/flash, show spawned gifts after departure. Queue terminal overlays until movement/delivery completes. Drop late callbacks when the attempt ends.
5. Level 1 shows a nonblocking directional hint until the first successful move. On win call meta.clear once, celebrate, showWin and offer eligible double; refresh reward view after ad. Next on 30 opens final screen. On earlier levels, start the interstitial countdown automatically on the onward transition when Meta allows it. On loss showLose and support retry, map or eligible rewarded time. A completed rewarded time ad calls addTime(30) on the same Game. On retry or exit after a finalized loss, start the interstitial countdown automatically when Meta allows it. Navigate after completion or early close. Show pause for resume/restart/menu. Settings writes both flags and shop confirm/cancel returns to the refreshed catalog. Keep one active modal/transaction; recheck attempt on callbacks. Supply Date.now() to Meta, actual elapsed visible delta to tick.
6. Gate timer and board input during modals; keep UI countdown interactive. On document hide or blur clear drag, freeze gameplay, tweens, emitters, audio and countdown. On visibility return reset elapsed-time baseline and preserve any existing modal pause. Listen for resize/orientation, call scale.refresh() on orientation change, and recompute layout without a refresh loop or restarting the level. Clean listeners, timers, tweens, emitters and game references on shutdown.
7. Pool one emitter per effect type, fire explode() on delivery/clear, cap their combined live particles at 300. Use a cached board layer, ≤150 draw-heavy objects total including UI. Enable glow only with available WebGL FX; keep Canvas feedback via tween/tint. No allocations in steady-state update. Optional procedural WebAudio cues unlock on first input and respect toggles. No preload audio transfer.

## Acceptance checks

- `npm test` and `npm run build` exit 0. `npm run dev` with isolated ports opens the playable loop from the existing entry. Test touch and mouse, diagonal drag locking, rapid taps, canceled drags, bumps, delivery/clear, loss/retry, pause, hide/return, orientation changes and repeated scene transitions. Record stub coverage versus integrated checks.
- At 390×844 verify readable HUD, accessible map, gift and conveyor colours in fallback mode, no console errors, leaks or lost time in background. Exercise Canvas fallback in a local preview. Record measured FPS on available hardware and peak FX/object counts; phone target 60 fps, floor 45. Defer unavailable device evidence explicitly to Lead.

## Lead requests

In src/main.ts call configureScenes with real ports and register the four scenes in order per [README](README.md). Replace temporary stubs after integration smoke.

## Out of scope

Reimplementing rules/solver, persistence, final popup artwork/logic, authoring levels or atlas, main.ts edits and new dependencies.
