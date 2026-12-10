import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const sharp = createRequire(import.meta.url)(process.env.SHARP_MODULE || 'sharp');
const source = new URL('../../art/boosters/', import.meta.url);
const output = new URL('../../public/assets/', import.meta.url);
const rows = [
  [['ice_corner', 128, 128], ['grinch_run', 96, 120], ['grinch_grab', 96, 120],
    ['booster_slot', 72, 72], ['booster_slot_locked', 72, 72]],
  [['booster_rocket', 64, 64], ['booster_freeze', 64, 64], ['booster_grinch', 64, 64],
    ['snowflake_big', 64, 64], ['rocket_fly', 28, 64], ['booster_count_badge', 24, 24],
    ['spark', 16, 16], ['smoke', 32, 32]],
];
const width = 1024;
const height = 512;
const gutter = 2;
const frames = {};
const layers = [];
let y = gutter;
for (const row of rows) {
  let x = gutter;
  let rowHeight = 0;
  for (const [name, logicalWidth, logicalHeight] of row) {
    const path = fileURLToPath(new URL(name + '.svg', source));
    const { data, info } = await sharp(path).png().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info;
    if (w !== logicalWidth * 2 || h !== logicalHeight * 2) throw Error('Wrong 2× size for ' + name);
    if (x + w + gutter > width || y + h + gutter > height) throw Error('Atlas overflow at ' + name);
    layers.push({ input: data, left: x, top: y });
    frames[name] = {
      frame: { x, y, w, h }, rotated: false, trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w, h }, sourceSize: { w, h },
    };
    x += w + gutter;
    rowHeight = Math.max(rowHeight, h);
  }
  y += rowHeight + gutter;
}
const png = await sharp({ create: { width, height, channels: 4, background: '#00000000' } })
  .composite(layers).png({ compressionLevel: 9 }).toBuffer();
const meta = { image: 'boosters.png', size: { w: width, h: height }, format: 'RGBA8888', scale: '1' };
const json = JSON.stringify({ frames, meta }, null, 2) + '\n';
const bytes = png.length + Buffer.byteLength(json);
if (bytes > 160000) throw Error('Boosters atlas exceeds 160 KB');
await writeFile(new URL('boosters.png', output), png);
await writeFile(new URL('boosters.json', output), json);
console.log(Object.keys(frames).length, 'frames;', bytes, 'runtime bytes');
