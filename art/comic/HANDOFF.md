# Intro comic

Load `assets/comic.png` with `assets/comic.json` under the Phaser texture key `comic` when entering the story. Frames `panel1` through `panel4` follow narrative order. Each is 780 × 1688 pixels for a 390 × 844 portrait screen. Scenes supplies the localized captions and controls.

Use the unrotated frame rectangles in the JSON when slicing the PNG for Unity. Coordinates start at the top left. Each frame has a one-pixel border of duplicated edge pixels outside its rectangle for linear filtering.

Edit the four SVG sources and run `node art/comic/build.cjs` with Sharp installed, or set `SHARP_MODULE` to the absolute path of a local Sharp installation. The exporter checks the combined PNG and JSON against 300,000 bytes and writes `preview.png` from the exported frames.
