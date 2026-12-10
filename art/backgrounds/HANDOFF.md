# Level backgrounds

Place the selected image behind the board and HUD at (0, 0) with a top-left origin and an explicit display size of 390 × 844 logical pixels. The two new PNGs are opaque 780 × 1688 indexed images. Their central 350 × 560 logical pixels (x 20–370, y 142–702) have only muted siding and wood grain.

| Variant | Runtime file | Board frame | Board shadow | HUD text | HUD stroke |
| --- | --- | --- | --- | --- | --- |
| Night | `public/assets/level_bg_night.png` | `#C09472` | `#19182A` at 65% | `#FFF2D1` | `#292238`, 3 logical px |
| Snow | `public/assets/level_bg_snow.png` | `#607D90` | `#48657A` at 40% | `#233C50` | `#F8FCFF`, 3 logical px |
| Warm | `src/scenes/workshop-backdrop.png` | `#87543D` | `#542F30` at 50% | `#48292C` | `#FFF0D4`, 3 logical px |

Edit `level_bg_night.svg` or `level_bg_snow.svg` in this directory, then run `node scripts/art/render-backgrounds.mjs` with local Sharp. Set `SHARP_MODULE` to its installed path if needed. The renderer checks dimensions, indexed colour and the 180,000-byte limit before writing each asset.
