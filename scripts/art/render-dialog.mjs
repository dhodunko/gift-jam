import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const sharp = createRequire(import.meta.url)(process.env.SHARP_MODULE || 'sharp');
const source = new URL('../../art/dialog/', import.meta.url);
const output = new URL('../../public/assets/', import.meta.url);
const rows = [
  ['dialog_elf_happy', 'dialog_elf_sad', 'corner_holly', 'corner_candy'],
  ['btn_positive', 'btn_neutral'],
  ['btn_negative', 'corner_star'],
];
const size = 512;
const gutter = 2;
const frames = {};
const layers = [];
let y = gutter;
for (const row of rows) {
  let x = gutter;
  let rowHeight = 0;
  for (const name of row) {
    const path = fileURLToPath(new URL(name + '.svg', source));
    const { data, info } = await sharp(path).png().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info;
    if (x + w + gutter > size || y + h + gutter > size) throw Error('Dialog atlas overflow');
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
const png = await sharp({ create: { width: size, height: size, channels: 4, background: '#00000000' } })
  .composite(layers).png({ compressionLevel: 9 }).toBuffer();
const meta = { image: 'dialog.png', size: { w: size, h: size }, format: 'RGBA8888', scale: '1' };
const json = JSON.stringify({ frames, meta }, null, 2) + '\n';
const bytes = png.length + Buffer.byteLength(json);
if (bytes > 150000) throw Error('Dialog atlas exceeds 150 KB');
await writeFile(new URL('dialog.png', output), png);
await writeFile(new URL('dialog.json', output), json);
console.log(Object.keys(frames).length, 'frames;', bytes, 'runtime bytes');
