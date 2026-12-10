# Dialog art

Load the Phaser atlas as `dialog` from `assets/dialog.png` and `assets/dialog.json` under the Vite base URL. All eight frames are untrimmed and unrotated. Each logical pixel occupies two texture pixels.

| Frame | Logical size | Label or placement |
| --- | --- | --- |
| `btn_positive` | 120 × 56 | Confirm or continue. Use pastel cream `#FFF4DB` or white `#FFFFFF`. |
| `btn_neutral` | 120 × 56 | Watch ad. Use workshop ink `#422835` for contrast on cream. |
| `btn_negative` | 120 × 56 | Decline or quit. Use white `#FFFFFF` or pastel cream `#FFF4DB`. |
| `corner_holly` | 28 × 28 | Two leaves and two berries. |
| `corner_candy` | 28 × 28 | Striped candy cane. |
| `corner_star` | 28 × 28 | Gold star. |
| `dialog_elf_sad` | 96 × 96 | Loss dialog portrait. |
| `dialog_elf_happy` | 96 × 96 | Win dialog portrait. |

All three buttons use nine-slice margins of **16 left, 16 right, 16 top and 20 bottom** in logical pixels. Pass **32, 32, 32, 40** to Phaser in that order. For a button of logical size W × H, construct the NineSlice at 2W × 2H and apply scale 0.5. Center live text horizontally and raise it 2 logical pixels from the vertical midpoint to account for the bottom lip.

Draw one corner ornament above the button at scale 0.5 with center origin. Relative to the button's top-left, place its center at (6, 6) for the left corner or (W − 6, 6) for the right. The ornament frame extends 8 logical pixels beyond both edges. Portraits also use center origin and scale 0.5.

Regenerate offline with `node scripts/art/render-dialog.mjs`. Set `SHARP_MODULE` to a local Sharp package directory if needed. The renderer checks the combined export against 150,000 bytes.
