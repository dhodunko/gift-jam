// Run with Node and a local Sharp install (or point SHARP_MODULE at one).
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require(process.env.SHARP_MODULE || 'sharp');
const assets = path.resolve(__dirname, '../../public/assets');
const width = 780;
const height = 1688;

async function build() {
  const frames = {};
  const tiles = [];
  const tileWidth = width + 2;
  const tileHeight = height + 2;
  for (let i = 0; i < 4; i++) {
    const key = 'panel' + (i + 1);
    const source = path.join(__dirname, key + '.svg');
    const { data, info } = await sharp(source).png().toBuffer({ resolveWithObject: true });
    if (info.width !== width || info.height !== height) throw Error(key + ' has incorrect dimensions');
    const x = (i % 2) * tileWidth + 1;
    const y = Math.floor(i / 2) * tileHeight + 1;
    const padded = await sharp(data).extend({ top: 1, bottom: 1, left: 1, right: 1, extendWith: 'copy' }).png().toBuffer();
    tiles.push({ input: padded, left: x - 1, top: y - 1 });
    frames[key] = { frame: { x, y, w: width, h: height }, rotated: false, trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: width, h: height }, sourceSize: { w: width, h: height } };
  }
  const size = { w: 2 * tileWidth, h: 2 * tileHeight };
  const meta = { image: 'comic.png', format: 'RGBA8888', size, scale: '1' };
  const json = JSON.stringify({ frames, meta }, null, 2) + '\n';
  const canvas = (w, h) => sharp({ create: { width: w, height: h, channels: 3, background: '#56333a' } });
  const png = await canvas(size.w, size.h).composite(tiles)
    .png({ palette: true, colours: 96, dither: 0, effort: 9, compressionLevel: 9 }).toBuffer();
  if (png.length + Buffer.byteLength(json) > 300000) throw Error('Comic exceeds 300 KB');
  await fs.writeFile(path.join(assets, 'comic.png'), png);
  await fs.writeFile(path.join(assets, 'comic.json'), json);
  const thumbnails = [];
  for (const { frame } of Object.values(frames)) {
    const input = await sharp(png).extract({ left: frame.x, top: frame.y, width, height })
      .resize(195, 422).png().toBuffer();
    thumbnails.push({ input, left: thumbnails.length * 199, top: 0 });
  }
  await canvas(792, 422).composite(thumbnails).png().toFile(path.join(__dirname, 'preview.png'));
}

build().catch(error => { console.error(error); process.exitCode = 1; });
