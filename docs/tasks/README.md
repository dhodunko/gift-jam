# Gift Jam · area tasks and freeze gate

All times are Kyiv. Start six independent worktrees around 12:15. Aim for a playable loop at 13:30, feature freeze at 16:30 and final deploy/full smoke at 16:45 (link by 17:00). Each row is one task for one gpt-6.2-sol agent at medium effort, budgeted at 60–90 minutes.

| Task | Branch | Lead merge dependency |
|---|---|---|
| [Core](core.md) | area/Core/slide-and-solve | First group. Publishes Game factory and solver. |
| [Meta](meta.md) | area/Meta/offline-economy | First group. Injected storage, mock transactions. |
| [Art](art.md) | area/Art/workshop-atlas | First group. Commits runtime-ready assets. |
| [UI](ui.md) | area/UI/workshop-popups | First group. Standalone callbacks. |
| [Levels](levels.md) | area/Levels/campaign | Develop immediately. Update against merged Core and run the solver gate. |
| [Scenes](scenes.md) | area/Scenes/play-loop | Develop with local ports. Integrate real Core, Meta, Levels, UI and Art after their merges. |

## Common delivery rules

Work only in the task's listed paths in its own worktree. Read AGENTS.md, STATUS.md, DECISIONS.md, docs/GDD.md, this spec set and any existing area HANDOFF. Use Node 22 and the locked dependencies (`npm ci`). Only Lead edits src/shared, src/main.ts, package files, Vite config or .github. Colocate new tests in the owned area. Each author opens one PR to main with a player/tester-readable title, changed behavior, commands and observed results, including skips. Use the AGENTS.md role prefix for captain-agent PR bodies. Update the owned HANDOFF with import paths, entry points and pending integration checks. Only Lead squash-merges.

Import shared contracts or use the documented local structural fixtures until integration. Artifacts travel through the repo. No schema changes, packages, services or copied assets are needed. Keep rules and content portable to Unity: plain synchronous data and deterministic logic, explicit seeds when used, no framework or browser state in rules. Keep presentation in Scenes/UI, exported art files in assets and configuration in JSON. Maintain the Phaser chunk. Across all producers combined, budget ≤3 MB initial download, ≤300 live particles and ≤150 draw-heavy objects. Target 60 fps on a mid-range phone with a floor of 45. Gate WebGL effects, pool emitters, allocate nothing in steady-state update, stop timer and FX on hide and clean up on shutdown.

## Lead integration

1. Review Core, Meta, Art and UI independently and squash as each goes green. Confirm each CI build/deploy. For the 13:30 loop prioritize a real slide, bump, delivery and win. Mark any remaining fixture in STATUS.md. Have the Levels author update against Core; the optional import must discover src/core/index.ts. Run `npx vitest run src/levels --reporter=verbose`. Require 30 distinct base solves plus all enabled variants replayed to Won, zero skips, no mocked solver. Clear cap failures or unplayable content before signing off.
2. Merge the Scenes PR with a working fallback. In a Lead integration change import createGame, getLevel, createMeta, the UI namespace and the named scene exports from their area barrels. Instantiate Meta once per application. Acquire window.localStorage in a try block and supply a session store when access fails. Keep the twist flag false until vote #10 is recorded. Bind the exact shape before constructing Phaser.Game:

   ```ts
   configureScenes({
     createGame,
     getLevel: id => getLevel(id, enableTwist),
     meta: createMeta(storage),
     ui: popups,
     atlasAvailable: true
   })
   ```

   Set the main scene list to [BootScene, MenuScene, LevelMapScene, GameScene]. Keep FIT, 390×844 and Phaser.AUTO with Canvas fallback. Verify workshop.png/json and theme.json use the Pages base. Exercise real ports first, then remove runtime fixture implementations in coordination with Scenes. Keep only local interfaces needed at composition. Use the real campaign and fresh games on retries.
3. Trace one complete transaction of each kind. A button opens confirmation, Scenes obtains a Meta result, then applies the Core time grant or refreshes UI once. Restart/exit/shutdown invalidates callbacks. Core emits authoritative movement and status events. Double reward does not call clear a second time. Unlock and settings survive reload. Menu, map, loss, final and purchase/ad cancellation routes all return to an actionable screen.
4. Run `npm test` and `npm run build` on the integrated revision. Run `npm run preview`, open /gift-jam/, verify the split Phaser chunk, frame names, startup requests and transfer size on a cold load. Verify the deployed Pages build number before recording live results. Keep test output, device, browser, build id and outstanding failures in STATUS.md.

## 16:30 freeze checklist

- [ ] All six areas integrated with real ports and the approved theme/feature flag. Pending votes default to cozy workshop and twist off. Only balance changes with the level owner's current approval are applied.
- [ ] Full suite and production build green. All 30 campaign solutions and alternate enabled variants replay. Level 1 teaches an actual drag without a timer. Check a narrow exit, hole and split board on device.
- [ ] Run live smoke at 390×844 in incognito and on a phone. Verify loading, menu, paged map, drag/slide/bump, delivery, win/lose, retry, pause, settings, shop, seasons teaser and level-30 final. Verify Ukrainian text, gift and conveyor colours, touch bounds, rotation, hidden-tab pause and clean console.
- [ ] Fresh save has 200 coins. First clear gives 50 and one star exactly once; rewarded double grants only the extra 50. Paid time costs 100. Early-close rewarded gives nothing; completed rewarded time revives once per attempt. Verify both ad pacing limits, early levels, No Ads, starter ownership and persisted progress.
- [ ] Verify pooled delivery/clear effects, Canvas fallback, actual cold transfer and frame performance on a named device. Record measured results separately from unmeasured checks. Check live version and record every outstanding issue with owner and repro.
- [ ] At 16:30 freeze features. Use the remaining minutes for bugs, polish, levels and audio within existing scope. Re-run affected checks after each fix. At 16:35 pin the most recent smoke-passing revision in STATUS.md. At 16:45 deploy and run full live smoke; use the pinned revision if a P0 requires rollback. Hand the verified URL to the captain.
