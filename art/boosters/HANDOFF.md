# Booster atlas

Load Phaser texture key `boosters` from `assets/boosters.png` and `assets/boosters.json` under the Vite base URL. Use scale 0.5 for the logical sizes below. The JSON hash stores untrimmed, unrotated rectangles in 2× texture pixels. Origins are normalized Phaser coordinates measured from the top left.

| Frame | Logical size | Origin | Placement or animation |
| --- | --- | --- | --- |
| `booster_rocket` | 64 × 64 | (0.5, 0.5) | Center on the slot. Tip forward briefly at launch. |
| `booster_freeze` | 64 × 64 | (0.5, 0.5) | Center on the slot. Pulse once as frost appears. |
| `booster_grinch` | 64 × 64 | (0.5, 0.5) | Center on the slot. Give the badge a quick sideways tilt on activation. |
| `booster_slot` | 72 × 72 | (0.5, 0.5) | Draw behind the icon, leaving a 4 px border. |
| `booster_slot_locked` | 72 × 72 | (0.5, 0.5) | Show alone to reveal the lock in the center. |
| `booster_count_badge` | 24 × 24 | (0.5, 0.5) | Overlay the slot’s upper-right edge and center live count text on it. |
| `rocket_fly` | 28 × 64 | (0.5, 0.5) | Points up. Rotate with the flight path and puff smoke behind the flame. |
| `grinch_run` | 96 × 120 | (0.5, 0.95) | Faces right. Bob the feet by 2 px as the sack trails behind. |
| `grinch_grab` | 96 × 120 | (0.5, 0.95) | Swap at the same ground anchor. Bring the target to the fingertips near logical (91, 50), then retreat. |
| `snowflake_big` | 64 × 64 | (0.5, 0.5) | Scale outward and rotate a few degrees as the corners frost over. |
| `ice_corner` | 128 × 128 | (0, 0) | Top-left master. Place each copy at the top left of its 128 × 128 corner rectangle. Use flipX on the right and flipY at the bottom. Fade all four together. |
| `spark` | 16 × 16 | (0.5, 0.5) | Burst a few stars at impact, then shrink and fade. |
| `smoke` | 32 × 32 | (0.5, 0.5) | Expand and fade a pooled puff along the rocket trail. |

Regenerate offline with `node scripts/art/render-boosters.mjs`. Set `SHARP_MODULE` to the local Sharp package directory if needed. The renderer checks every SVG's raster dimensions and the combined 160,000-byte budget before writing the atlas.
