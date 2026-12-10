import { createRequire } from 'node:module';
import { readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Offline Sharp installation on the art workstation; production uses the checked-in atlas.
const sharp = createRequire(import.meta.url)(process.env.SHARP_MODULE || 'sharp');
const source = new URL('../../art/menu/', import.meta.url);
const output = new URL('../../public/assets/', import.meta.url);
const sprites = [];
for (const file of (await readdir(source)).filter(name => name.endsWith('.svg')).sort()) {
  const { data, info } = await sharp(fileURLToPath(new URL(file, source))).png().toBuffer({ resolveWithObject: true });
  sprites.push({ name: file.slice(0, -4), input: data, width: info.width, height: info.height });
}
sprites.sort((a, b) => b.height - a.height || b.width - a.width);

// Place each sprite on the lowest available horizontal run, leaving clear gutters.
const width = 2048;
const gutter = 2;
const skyline = new Uint16Array(width);
const layers = [];
const frames = {};
for (const { name, input, width: w, height: h } of sprites) {
  let left = 0;
  let top = Infinity;
  for (let x = gutter; x + w + gutter <= width; x++) {
    if (x > gutter && skyline[x] === skyline[x - 1]) continue;
    const y = Math.max(...skyline.subarray(x, x + w + gutter)) + gutter;
    if (y < top) { left = x; top = y; }
  }
  if (top + h + gutter > 2048) throw Error('Menu exceeds 2048px atlas');
  skyline.fill(top + h, left, left + w + gutter);
  layers.push({ input, left, top });
  frames[name] = {
    frame: { x: left, y: top, w, h }, rotated: false, trimmed: false,
    spriteSourceSize: { x: 0, y: 0, w, h }, sourceSize: { w, h },
  };
}
const height = Math.max(...skyline) + gutter;
const png = await sharp({ create: { width, height, channels: 4, background: '#00000000' } })
  .composite(layers).png({ compressionLevel: 9 }).toBuffer();
const meta = { image: 'menu.png', size: { w: width, h: height }, format: 'RGBA8888', scale: '1' };
const json = JSON.stringify({ frames, meta }, null, 2) + '\n';
if (png.length + Buffer.byteLength(json) > 600000) throw Error('Menu exceeds 600 KB');
await writeFile(new URL('menu.png', output), png);
await writeFile(new URL('menu.json', output), json);
console.log(sprites.length, 'frames;', png.length + Buffer.byteLength(json), 'runtime bytes');
