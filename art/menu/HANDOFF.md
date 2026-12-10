# Main menu art

Load Phaser atlas key `menu` from `assets/menu.png` and `assets/menu.json` under the Vite base URL. All frames are untrimmed and unrotated. Each standalone SVG uses the sketch's 390 × 844 coordinates in its viewBox and exports at 2×. Place images with `setOrigin(0, 0).setScale(0.5)`. The table gives top-left scene coordinates, including transparent margins, and logical display sizes.

## Placement in draw order

Use the table order for depth. At each stage show all layers unlocked so far. Keep the star and characters in front of the lights. Animate only the opacity of the lights and glow for twinkle. At reduced motion leave both at full opacity. Choose one avatar face and one play backplate. Draw dynamic text over the corresponding backplate. Use the wheel disc and pointer only in the wheel modal.

| Frame | Top-left (x, y) | Display size | Use |
| --- | --- | --- | --- |
| `background` | 0, 0 | 390 × 844 | Always |
| `tree_bare` | 80, 189 | 230 × 348 | Always, including pot and contact shadow |
| `garland_off` | 95, 249 | 200 × 241 | Stage 3 · cord |
| `garland_lights` | 95, 249 | 200 × 245 | Stage 3 · lit bulbs and halos |
| `ornaments` | 122, 240 | 150 × 242 | Stage 2 |
| `star_glow` | 143, 134 | 104 × 104 | Stage 4 · halo and glints |
| `star` | 169, 159 | 52 × 52 | Stage 4 |
| `santa_with_gifts` | 65, 437 | 94 × 101 | Stage 1 |
| `mrs_claus` | 267, 437 | 53 × 73 | Stage 2 |
| `logo_plaque` | 140, 47 | 110 × 70 | Always · hanging sign behind the HUD |
| `ribbon` | 100, 540 | 191 × 29 | Stage 4 onward · backplate for localized live text |
| `cream_chip` | 52, 6 | 106 × 50 | Coins chip, reusable for lives, points and progress |
| `avatar_frame` | 3, 6 | 48 × 50 | Profile base |
| `avatar_santa` | 3, 6 | 48 × 50 | Profile face |
| `avatar_elf` | 3, 6 | 48 × 50 | Profile face |
| `avatar_reindeer` | 3, 6 | 48 × 50 | Profile face |
| `coin` | 58, 18 | 24 × 24 | Coins |
| `heart` | 165, 18 | 24 × 24 | Lives |
| `decoration_point` | 270, 18 | 24 × 24 | Decoration points |
| `plus` | 112, 8 | 44 × 44 | Coins plus. Lives plus at (217, 8) |
| `gear` | 338, 6 | 48 × 48 | Settings including tile |
| `side_tile` | 5, 274 | 64 × 72 | Backplate. Also (5,353) and (321,274) |
| `no_ads` | 19, 278 | 36 × 36 | Side tile icon |
| `wheel_icon` | 19, 357 | 36 × 36 | Side tile icon |
| `shop` | 335, 278 | 36 × 36 | Side tile icon |
| `progress_badge` | 178, 568 | 34 × 34 | Badge behind next decoration |
| `gift` | 184, 569 | 22 × 26 | Next decoration · on progress badge |
| `play_green` | 23, 645 | 344 × 88 | Play backplate |
| `play_orange` | 23, 645 | 344 × 88 | Play backplate |
| `play_red` | 23, 645 | 344 × 88 | Play backplate |
| `nav_bar` | -6, 753 | 402 × 103 | Navigation backplate |
| `nav_active` | 137, 759 | 116 × 70 | Active navigation tab |
| `home` | 179, 768 | 32 × 32 | Navigation icon |
| `trophy` | 49, 768 | 32 × 32 | Navigation icon |
| `teams` | 309, 764 | 32 × 32 | Navigation icon |
| `wheel_disc` | 75, 302 | 240 × 240 | Modal placement suggestion |
| `wheel_pointer` | 180, 292 | 30 × 38 | Fixed above disc |

## Nine-slice and text

The margins below are source pixels in Phaser argument order (left, right, top, bottom). Supply the requested display width and height **times two** to the NineSlice constructor and apply scale 0.5. For example, the default play button uses 688 × 176 with margins (56, 56, 56, 66).

| Frames | Source margins | Placement details in logical pixels |
| --- | --- | --- |
| `play_green`, `play_orange`, `play_red` | 56, 56, 56, 66 | Normal, hard and very hard. Center text at x = 195 with baseline y = 683. Place a difficulty badge centered at (195, 702) and label it from level data. |
| `nav_bar` | 46, 46, 46, 46 | Draw the full rectangle from (−6, 753). The viewport clips the bottom and sides as in the sketch. |
| `cream_chip` | 50, 50, 46, 48 | Coins use the listed size. Lives at (159, 6) use 104 × 50. Points at (264, 6) use 72 × 50. Progress at (60, 588) uses 270 × 50. |

Center resource text at x = 96, 202 and 312 with baseline y = 35. Side labels center at x = 37 and 353. Keep the wheel and no-ads captions on two lines below the icons. Center the completion text on the ribbon at (195, 553.5). Keep HUD balances, difficulty and level labels as live text. Use at least 44 × 44 logical pixels per interactive control.

## Wheel modal

The modal coordinates are proposed because the approved sketches depict the main menu. Rotate the disc around its center (195, 422) with origin (0.5, 0.5). Keep the pointer stationary. Segment 0 is centered at twelve o’clock. Indices increase clockwise in 45° steps, alternating coins (even) and lives (odd). Finish rotation at −45° × the awarded segment index modulo 360°. Reward quantities come from game data.

## Unity import

Import the atlas as a Multiple sprite texture. For each JSON frame, use the pixel rectangle (x, atlas height − y − h, w, h) in Unity’s bottom-left coordinate system.

## Offline export

Run `node scripts/art/render-menu.mjs` with Sharp available locally. Set `SHARP_MODULE` to its absolute package directory when using the workstation's preinstalled copy. The script packs the SVGs with transparent gutters and checks the combined PNG and JSON against 600,000 bytes before writing them.
