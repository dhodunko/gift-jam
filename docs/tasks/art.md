# Art · cozy workshop atlas

## Goal

Give each board element a recognizable silhouette and keep matching gifts and conveyors readable without colour. Deliver original, portable artwork in one 60–90 minute PR on `area/Art/workshop-atlas`. Follow [common delivery rules](README.md).

## Owned folders

Only `public/assets/`, `scripts/art/` and `art/src/*.svg` (the explicit source-art exception). Put HANDOFF.md in scripts/art. Keep source and rendering utilities outside the shipped asset directory.

## Public API

A file contract served relative to Vite's base URL. Commit `public/assets/workshop.png`, `public/assets/workshop.json` (Phaser JSON Hash, texture key workshop), and `public/assets/theme.json`. The consumer-facing TS shape for the latter is:

```ts
interface WorkshopTheme {
  name: string
  background: string
  board: string
  ink: string
  button: string
  giftColors: string[]
}
```

Use CSS hex colours. giftColors follows GiftColor order. Use these exact case-sensitive frame names without extensions:

| Frames | Drawing convention |
|---|---|
| gift-0 … gift-4 | Square base with a central symbol and safe nine-slice edges. For a 64 px frame keep corners inside 12 px bands. |
| belt-0-1 … belt-4-2 | All ten colour/width combinations. Faces up by default. Width 2 spans two tiles. Same symbol as its gift. |
| elf-idle, elf-pack, elf-cheer | Common feet anchor, same dimensions. |
| santa, reindeer, snowman, sleigh, tree | Three distinct mascots, separate sleigh and evergreen. |
| tile, hole, logo, button-primary, button-secondary, coin | Table surface, blocked recess, legible “Gift Jam”, stretchable buttons, currency. |
| spark, snow, star | Small transparent particle textures suitable for tinting. |

## Consumes

Read sketch `docs/sketches/A_cozy_workshop.png` and shared COLOR_SYMBOL (star, snowflake, bell, tree, heart). No area code imports or external assets. Vote #9 is open. Theme JSON is the single editable colour source for rendering; keep filenames, metrics and frame keys stable across styles.

## Implementation plan

1. Draw original SVG sources in art/src using semantic colour tokens/classes. Use one cell scale, generous outlines, warm wood and winter accents from sketch A. Make symbols distinguishable at phone tile size. Place frames in a deterministic sheet with transparent gutters (≥2 px), untrimmed and unrotated. Aim for a power-of-two sheet.
2. Write `scripts/art/render.mjs` using built-in Node modules. Read theme and SVGs, substitute palette, compose a transparent local sheet at explicit integer coordinates and emit the atlas frames/meta with matching dimensions. Render locally with headless Brave at `/Applications/Brave Browser.app/Contents/MacOS/Brave Browser` using --headless=new, --screenshot=<absolute output>, --window-size=<w>,<h>, device scale factor 1, transparent background and a zero-margin page. Verify screenshot dimensions, alpha and edge clipping. Commit the resulting PNG and JSON. The pre-rendered PNG frames and standalone SVG sources must be usable outside Phaser.
3. Add `scripts/art/check.mjs` using Node built-ins to verify required keys, bounds, sheet dimensions, non-overlap, palette order/count and shipped byte total. Document local regeneration and anchor/orientation conventions in HANDOFF.md. CI/build consumes committed files without launching Brave.
4. Inspect the PNG on light and dark backgrounds, and at logical phone size. Check both belt widths, nine-slice corners, centred symbols, sharp logo and transparent particles.

## Acceptance checks

- On the art workstation `node scripts/art/render.mjs` produces the committed sheet and atlas. `node scripts/art/check.mjs` exits 0 and prints the shipped byte count ≤2,000,000. Check actual PNG visually and record dimensions.
- `npm test` and `npm run build` exit 0 with the PNG already present. dist/assets contains the sheet, atlas and theme. Keep headroom for the total 3 MB initial transfer budget.

## Lead requests

Enable atlas loading in Scenes when the committed assets are present. Confirm vote #9 before requesting a style replacement.

## Out of scope

Audio files, network downloads, new render dependencies, CI rasterization, animated sprite rigs and gameplay code. Scenes may synthesize short cues after first input.
