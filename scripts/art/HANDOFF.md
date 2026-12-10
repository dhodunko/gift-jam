# Art handoff

The Cozy Workshop atlas contains 36 untrimmed, unrotated frames in a 1024 × 1024 RGBA PNG. The workshop PNG and frame JSON total 199,521 bytes.

The [dialog atlas handoff](../../art/dialog/HANDOFF.md) lists button slice margins, corner placements and elf portrait sizes.

The [furniture atlas handoff](../../art/furniture/HANDOFF.md) gives the placement, glow overlays and progress icons for decoration stages 5–8.

The [booster atlas handoff](../../art/boosters/HANDOFF.md) lists all 13 frames, their logical sizes and animation anchors.

## Scenes and UI

Load the atlas with texture key `workshop` from `import.meta.env.BASE_URL + 'assets/workshop.png'` and the matching `workshop.json`. Load `theme.json` from the same directory. It contains the theme name, four CSS hex UI colors and the five gift colors.

| Frames | Pixel size and placement |
| --- | --- |
| `gift-0` through `gift-4` | 64 × 64. Nine-slice bands are 12 px on each edge. The badge is centered at (32, 32) and scales with the center patch on rectangular gifts. |
| `belt-0-1` through `belt-4-2` | Width 1 is 192 × 192. Width 2 is 384 × 192. Each cell displays at 64 logical pixels. Use the center origin. Chevrons face up. Rotate 0°, 90°, 180°, or 270° for Top, Right, Bottom, or Left respectively. |
| `elf-idle`, `elf-pack`, `elf-cheer` | 64 × 80 with a shared feet anchor at (32, 75), normalized to (0.5, 0.9375). |
| `santa`, `reindeer`, `snowman` | 80 × 80, with the ground line near y = 75. |
| `sleigh`, `tree` | 144 × 96 and 88 × 96 respectively. |
| `sleigh-0`, `sleigh-1`, `sack-0`, `sack-1` | The conveyor sleighs are 192 × 96 and the sacks are 96 × 112. The variants use workshop gift colours and share the same center origin per prop. |
| `tile`, `hole` | 64 × 64. |
| `button-primary`, `button-secondary` | 128 × 48. Use 14 px nine-slice bands on each edge. |
| `logo`, `coin` | 224 × 96 and 48 × 48 respectively. The logo lettering is outlined as SVG paths. |
| `spark`, `snow`, `star` | 32 × 32. White artwork on transparent backgrounds for tinting. |

Gift and belt suffixes follow `GiftColor` order. Red uses a star, blue a snowflake, green a bell, gold a tree and purple a heart. The digits after each belt color are its width in tiles. To import individual PNGs in Unity, crop the atlas using the top-left pixel rectangles in the JSON. The SVG sources in `art/src/` can also be opened independently.

## Regeneration and verification

1. Edit colors in `public/assets/theme.json` or artwork in `art/src/`. The renderer inserts the correct symbol into all three matching templates and selects each pose from `elf.svg`. Keep the frame keys and dimensions stable.
2. Run `node scripts/art/render.mjs` with a local Sharp installation. Set `SHARP_MODULE` to its module path if needed. The renderer rasterizes the composed SVG offline and validates the staged atlas before copying it into the game.
3. Run `node scripts/art/check.mjs` to check the shipped frame keys, geometry, gutters, visible pixels, palette mapping and asset limit.

The offline crops in `art/crisp-check/` compare both belt widths, all five symbols and the four exit props. The game fits the board in a fixed 390 × 844 canvas. Phone display quality still needs device verification.

## Lead

Enable atlas loading when integrating Scenes, using the Vite base URL. Confirm vote #9 before requesting a replacement style.
