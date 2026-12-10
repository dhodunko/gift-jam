import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';
import { colors, sheet, sprites } from './layout.mjs';

const assets = process.argv[2] ? pathToFileURL(process.argv[2] + '/') : new URL('../../public/assets/', import.meta.url);
const source = new URL('../../art/src/', import.meta.url);
const read = name => readFileSync(new URL(name, assets));
const theme = JSON.parse(read('theme.json'));
const atlas = JSON.parse(read('workshop.json'));

const shared = readFileSync(new URL('../../src/shared/types.ts', import.meta.url), 'utf8');
const enumBody = shared.match(/enum GiftColor\s*\{([^}]+)\}/)?.[1];
const sharedColors = Array.from(enumBody.matchAll(/(\w+)\s*=\s*(\d+)/g), ([, name, index]) => [name, Number(index)]);
assert.deepEqual(colors.map((name, index) => [name, index]), sharedColors, 'GiftColor order');

assert.equal(typeof theme.name, 'string');
assert(theme.name.trim(), 'Theme name is empty');
assert.equal(theme.giftColors.length, colors.length, 'Gift palette count');
for (const value of [theme.background, theme.board, theme.ink, theme.button, ...theme.giftColors]) {
  assert.equal(typeof value, 'string');
  assert.match(value, /^#[a-f\d]{6}$/i, 'Expected a six-digit CSS hex color');
}
assert.equal(new Set(theme.giftColors.map(color => color.toLowerCase())).size, colors.length, 'Distinct gift colors');

const required = [
  ...sharedColors.flatMap(([, index]) => [`gift-${index}`, `belt-${index}-1`, `belt-${index}-2`]),
  'elf-idle', 'elf-pack', 'elf-cheer', 'santa', 'reindeer', 'snowman', 'sleigh', 'tree',
  'sleigh-0', 'sleigh-1', 'sack-0', 'sack-1',
  'tile', 'hole', 'logo', 'button-primary', 'button-secondary', 'coin', 'spark', 'snow', 'star',
];
assert.deepEqual(Object.keys(atlas.frames).sort(), required.sort(), 'Atlas frame keys');
assert.equal(atlas.meta.image, 'workshop.png');
assert.equal(atlas.meta.format, 'RGBA8888');
assert.equal(atlas.meta.scale, '1');
assert.deepEqual(atlas.meta.size, { w: sheet.width, h: sheet.height }, 'Atlas dimensions');

const { width, height } = sheet;
const covered = new Uint8Array(width * height);
for (const [index, sprite] of sprites.entries()) {
  const { key, file = key, x, y } = sprite;
  const svg = readFileSync(new URL(`${file}.svg`, source), 'utf8');
  const [, sourceWidth, sourceHeight] = svg.match(/^<svg\b[^>]*\bwidth="(\d+)"[^>]*\bheight="(\d+)"/);
  const w = Number(sourceWidth) * (sprite.scale ?? 1);
  const h = Number(sourceHeight) * (sprite.scale ?? 1);
  const entry = atlas.frames[key];
  assert.deepEqual(entry.frame, { x, y, w, h }, `${key} frame rectangle`);
  assert.deepEqual(entry.spriteSourceSize, { x: 0, y: 0, w, h }, `${key} sprite source rectangle`);
  assert.deepEqual(entry.sourceSize, { w, h }, `${key} source dimensions`);
  assert.equal(entry.rotated, false, key);
  assert.equal(entry.trimmed, false, key);
  assert(x >= 2 && y >= 2 && x + w <= width - 2 && y + h <= height - 2, `${key} sheet bounds`);
  for (const previous of sprites.slice(0, index)) {
    const other = atlas.frames[previous.key].frame;
    assert(x >= other.x + other.w + 2 || other.x >= x + w + 2 ||
      y >= other.y + other.h + 2 || other.y >= y + h + 2, `${key} needs a two-pixel gutter from ${previous.key}`);
  }
  for (let row = y; row < y + h; row++) {
    covered.fill(index + 1, row * width + x, row * width + x + w);
  }
}

// Unfilter the PNG scanlines to verify actual pixels, including alpha in every gutter.
const png = read('workshop.png');
assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'PNG signature');
const data = [];
for (let cursor = 8; cursor < png.length;) {
  const length = png.readUInt32BE(cursor);
  const type = png.toString('ascii', cursor + 4, cursor + 8);
  const chunk = png.subarray(cursor + 8, cursor + 8 + length);
  assert(chunk.length === length && cursor + 12 + length <= png.length, 'Incomplete PNG chunk');
  if (type === 'IHDR') {
    assert.equal(chunk.readUInt32BE(0), width, 'PNG width');
    assert.equal(chunk.readUInt32BE(4), height, 'PNG height');
    assert.deepEqual([...chunk.subarray(8)], [8, 6, 0, 0, 0], 'Expected non-interlaced 8-bit RGBA');
  }
  if (type === 'IDAT') data.push(chunk);
  cursor += 12 + length;
}

function paeth(left, up, upperLeft) {
  const projected = left + up - upperLeft;
  const leftDistance = Math.abs(projected - left);
  const upDistance = Math.abs(projected - up);
  const cornerDistance = Math.abs(projected - upperLeft);
  if (leftDistance <= upDistance && leftDistance <= cornerDistance) return left;
  return upDistance <= cornerDistance ? up : upperLeft;
}

const scanlines = inflateSync(Buffer.concat(data));
const stride = width * 4;
assert.equal(scanlines.length, height * (stride + 1), 'PNG scanline count and length');
const pixels = Buffer.alloc(height * stride);
for (let row = 0; row < height; row++) {
  const start = row * (stride + 1);
  const filter = scanlines[start];
  assert(filter <= 4, 'Invalid PNG scanline filter');
  for (let column = 0; column < stride; column++) {
    const offset = row * stride + column;
    const left = column >= 4 ? pixels[offset - 4] : 0;
    const up = row > 0 ? pixels[offset - stride] : 0;
    const upperLeft = row > 0 && column >= 4 ? pixels[offset - stride - 4] : 0;
    const prediction = [0, left, up, Math.floor((left + up) / 2), paeth(left, up, upperLeft)][filter];
    pixels[offset] = scanlines[start + column + 1] + prediction;
  }
}

const visible = new Set();
for (const [index, frame] of covered.entries()) {
  if (pixels[index * 4 + 3] === 0) continue;
  assert(frame, `Non-transparent gutter at ${index % width}, ${Math.floor(index / width)}`);
  visible.add(frame);
}
assert.equal(visible.size, required.length, 'All atlas frames must have visible pixels');
for (const [index, color] of theme.giftColors.entries()) {
  for (const size of [1, 2]) {
    const { x, y, w } = atlas.frames[`belt-${index}-${size}`].frame;
    // This point sits on the conveyor's flat accent between two roller seams.
    const scale = atlas.frames[`belt-${index}-${size}`].frame.h / 64;
    const offset = (y + 23 * scale) * stride + (x + 13 * scale) * 4;
    assert.equal(pixels.subarray(offset, offset + 4).toString('hex'), color.slice(1).toLowerCase() + 'ff',
      `Conveyor palette slot ${index}, width ${size}`);
    const center = (y + 32 * scale) * stride + (x + w / 2) * 4;
    assert.equal(pixels.subarray(center, center + 4).toString('hex'), color.slice(1).toLowerCase() + 'ff',
      `Conveyor center uses the belt colour for slot ${index}, width ${size}`);
  }
}
for (const key of ['spark', 'snow', 'star']) {
  const { x, y, w, h } = atlas.frames[key].frame;
  assert.equal(pixels[(y * width + x) * 4 + 3], 0, `${key} transparent corner`);
  assert(pixels[((y + h / 2) * width + x + w / 2) * 4 + 3] > 0, `${key} visible center`);
}

function totalBytes(dir) {
  return readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => {
    const path = join(dir, entry.name);
    return sum + (entry.isDirectory() ? totalBytes(path) : statSync(path).size);
  }, 0);
}
const bytes = totalBytes(fileURLToPath(assets));
assert(bytes <= 2_000_000, `Shipped asset bytes exceed budget: ${bytes}`);
console.log(`${required.length} frames, ${width}×${height} RGBA PNG, ${bytes.toLocaleString('en-US')} shipped bytes.`);
