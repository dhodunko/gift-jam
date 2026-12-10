import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const sharp = createRequire(import.meta.url)(process.env.SHARP_MODULE || 'sharp');
const source = new URL('../../art/furniture/', import.meta.url);
const output = new URL('../../public/assets/', import.meta.url);
const width = 512;
const gutter = 2;
const layers = [];
const frames = {};
let x = gutter;
let y = gutter;
let rowHeight = 0;
const frameNames = [
  'furniture_armchair', 'furniture_fireplace', 'furniture_fireplace_glow',
  'furniture_gifts_pile', 'furniture_lamp_glow', 'furniture_shelf_lamp',
  'icon_stage_5', 'icon_stage_6', 'icon_stage_7', 'icon_stage_8',
];
for (const name of frameNames) {
  const file = name + '.svg';
  const { data, info } = await sharp(fileURLToPath(new URL(file, source))).png().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  if (w + gutter * 2 > width) throw Error(`Sprite too wide: ${file}`);
  if (x + w + gutter > width) {
    x = gutter;
    y += rowHeight + gutter;
    rowHeight = 0;
  }
  frames[name] = {
    frame: { x, y, w, h }, rotated: false, trimmed: false,
    spriteSourceSize: { x: 0, y: 0, w, h }, sourceSize: { w, h },
  };
  layers.push({ input: data, left: x, top: y });
  x += w + gutter;
  rowHeight = Math.max(rowHeight, h);
}
const height = y + rowHeight + gutter;
const meta = { image: 'furniture.png', size: { w: width, h: height }, format: 'RGBA8888', scale: '1' };
const json = JSON.stringify({ frames, meta }, null, 2) + '\n';
const png = await sharp({ create: { width, height, channels: 4, background: '#00000000' } })
  .composite(layers).png({ compressionLevel: 9 }).toBuffer();
const bytes = png.length + Buffer.byteLength(json);
if (bytes > 220000) throw Error('Furniture atlas exceeds 220 KB');
await writeFile(new URL('furniture.png', output), png);
await writeFile(new URL('furniture.json', output), json);
console.log(layers.length, 'frames;', bytes, 'runtime bytes');
