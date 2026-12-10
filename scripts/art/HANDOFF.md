# Art handoff

The Cozy Workshop atlas contains 36 untrimmed, unrotated frames in a 512 × 512 RGBA PNG. The files in `public/assets/` total 114,957 bytes, including the atlas and theme JSON.

## Scenes and UI

Load the atlas with texture key `workshop` from `import.meta.env.BASE_URL + 'assets/workshop.png'` and the matching `workshop.json`. Load `theme.json` from the same directory. It contains the theme name, four CSS hex UI colors and the five gift colors.

| Frames | Pixel size and placement |
| --- | --- |
| `gift-0` through `gift-4` | 64 × 64. Nine-slice bands are 12 px on each edge. The badge is centered at (32, 32) and scales with the center patch on rectangular gifts. |
| `belt-0-1` through `belt-4-2` | Width 1 is 64 × 64. Width 2 is 128 × 64. Use the center origin. Chevrons face up. Rotate 0°, 90°, 180°, or 270° for Top, Right, Bottom, or Left respectively. |
| `elf-idle`, `elf-pack`, `elf-cheer` | 64 × 80 with a shared feet anchor at (32, 75), normalized to (0.5, 0.9375). |
| `santa`, `reindeer`, `snowman` | 80 × 80, with the ground line near y = 75. |
| `sleigh`, `tree` | 144 × 96 and 88 × 96 respectively. |
| `sleigh-0`, `sleigh-1`, `sack-0`, `sack-1` | The conveyor sleighs are 96 × 48 and the sacks are 48 × 56. The variants use workshop gift colours and share the same center origin per prop. |
| `tile`, `hole` | 64 × 64. |
| `button-primary`, `button-secondary` | 128 × 48. Use 14 px nine-slice bands on each edge. |
| `logo`, `coin` | 224 × 96 and 48 × 48 respectively. The logo lettering is outlined as SVG paths. |
| `spark`, `snow`, `star` | 32 × 32. White artwork on transparent backgrounds for tinting. |

Gift and belt suffixes follow `GiftColor` order. Red uses a star, blue a snowflake, green a bell, gold a tree and purple a heart. The digits after each belt color are its width in tiles. To import individual PNGs in Unity, crop the atlas using the top-left pixel rectangles in the JSON. The SVG sources in `art/src/` can also be opened independently.

## Regeneration and verification

1. Edit colors in `public/assets/theme.json` or artwork in `art/src/`. The renderer inserts the correct symbol into all three matching templates and selects each pose from `elf.svg`. Keep the frame keys and dimensions stable.
2. Run `node scripts/art/render.mjs` on the art workstation with Brave installed at `/Applications/Brave Browser.app/Contents/MacOS/Brave Browser`. The script composes a transparent local sheet, screenshots it at scale 1 and validates the staged PNG and Phaser JSON Hash before replacing the shipped files.
3. Run `node scripts/art/check.mjs` to check frame keys, geometry, gutters, visible pixels, palette mapping and the 2 MB asset limit. Production builds use the checked-in atlas files.

The atlas validator passed. The PNG was inspected on light and dark backgrounds with 44 px gifts, both belt widths, the logo and particles. A separate preview exercised horizontal and vertical gift nine-slicing and both buttons. On Node 22.19.0, `npm test` passed all 43 tests and `npm run build` passed. All three runtime assets matched byte-for-byte in `dist/assets`. Those commands ran in a writable local copy because the worktree's shared `node_modules` link points outside the sandbox.

Headless Brave exited with SIGABRT in the sandbox, and the escalation request failed. The shipped PNG uses the same composed SVG rasterized offline with an installed renderer. The Brave screenshot path still needs a workstation run. The integrated Scenes loader, live transfer size and device performance remain integration checks.

Decision #11 adds four receiver frames to the same sheet. Headless Brave again exited with SIGABRT, so the existing offline Sharp renderer rasterized the updated sheet. The atlas validator passed all 36 frames.

## Lead

Enable atlas loading when integrating Scenes, using the Vite base URL. Confirm vote #9 before requesting a replacement style.
