import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const sharp = createRequire(import.meta.url)(process.env.SHARP_MODULE || 'sharp');

for (const variant of ['night', 'snow']) {
  const name = 'level_bg_' + variant;
  const source = new URL('../../art/backgrounds/' + name + '.svg', import.meta.url);
  const output = new URL('../../public/assets/' + name + '.png', import.meta.url);
  const png = await sharp(fileURLToPath(source)).removeAlpha()
    .png({ palette: true, colours: 256, dither: 0, compressionLevel: 9 }).toBuffer();
  const { width, height, isPalette } = await sharp(png).metadata();
  if (width !== 780 || height !== 1688 || !isPalette || png.length > 180000) {
    throw new Error(name + ' exceeds the size budget or has the wrong PNG format');
  }
  await writeFile(output, png);
  console.log(name, png.length, 'bytes');
}
