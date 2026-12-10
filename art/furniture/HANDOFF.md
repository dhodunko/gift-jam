# Room furniture · decoration stages 5–8

Load the Phaser JSON-hash atlas as `furniture` from `assets/furniture.png` and `assets/furniture.json` under the Vite base URL. Keep each room layer visible from its unlock stage onward. Stage 7 adds three wrapped parcels on the existing rug.

## Placement and draw order

Coordinates are logical pixels in the 390 × 844 menu. All room frames use top-left origin (0, 0) and scale 0.5. In back-to-front order, draw the menu background (which includes the round rug), the following rows, then the complete existing menu tree stack beginning with `tree_bare`. Santa, Mrs. Claus, the completion ribbon and all UI retain their existing depths above the furniture.

| Stage | Frame | Anchor (x, y) | Display size |
| --- | --- | --- | --- |
| 8 | `furniture_shelf_lamp` | (6, 176) | 60 × 67 |
| 8 | `furniture_lamp_glow` | (6, 176) | 60 × 67 |
| 6 | `furniture_fireplace` | (321, 416) | 68 × 88 |
| 6 | `furniture_fireplace_glow` | (321, 416) | 68 × 88 |
| 5 | `furniture_armchair` | (1, 431) | 67 × 81 |
| 7 | `furniture_gifts_pile` | (220, 502) | 75 × 38 |

Both glow overlays share their prop's full frame and anchor. Tween the overlay alpha for twinkle. For reduced motion, leave it at a fixed opacity.

## Progress button

Center the next unlock's icon at (195, 585) over the existing `menu/progress_badge`, using origin (0.5, 0.5) and scale 0.5. Each icon is 48 × 48 atlas pixels and displays at 24 × 24.

| Next stage | Icon | Motif |
| --- | --- | --- |
| 5 | `icon_stage_5` | Armchair and throw |
| 6 | `icon_stage_6` | Hearth and stocking |
| 7 | `icon_stage_7` | Wrapped parcels |
| 8 | `icon_stage_8` | Wreath and lantern shelf |

## Offline export

Run `node scripts/art/render-furniture.mjs` with Sharp installed locally, or set `SHARP_MODULE` to its absolute package path. Each SVG supplies a single untrimmed frame at 2×. The exporter leaves transparent gutters and checks the combined PNG and JSON against 220,000 bytes.
