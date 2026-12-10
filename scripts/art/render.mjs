import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sheet, sprites } from './layout.mjs';

import { createRequire } from 'node:module';

const sharp = createRequire(import.meta.url)(process.env.SHARP_MODULE || 'sharp');
const out = new URL('../../public/assets/', import.meta.url);
const source = new URL('../../art/src/', import.meta.url);
const theme = JSON.parse(readFileSync(new URL('theme.json', out), 'utf8'));
const [red, blue, pine, gold] = theme.giftColors;
function mix(first, second, weight) {
  const channels = [1, 3, 5].map(offset => {
    const a = Number.parseInt(first.slice(offset, offset + 2), 16);
    const b = Number.parseInt(second.slice(offset, offset + 2), 16);
    return Math.round((a * weight + b * (100 - weight)) / 100).toString(16).padStart(2, '0');
  });
  return `#${channels.join('')}`;
}
const white = '#FFFFFF';
const palette = {
  background: theme.background,
  wood: theme.board,
  ink: theme.ink,
  button: theme.button,
  red, blue, pine, gold,
  paper: mix(theme.background, white, 28),
  snow: mix(theme.background, white, 9),
  skin: mix(theme.background, white, 56),
  blush: mix(red, white, 48),
  'wood-light': mix(theme.background, theme.board, 76),
  'wood-deep': mix(theme.board, theme.ink, 53),
  'wood-shadow': mix(theme.board, theme.ink, 26),
  'button-light': mix(theme.button, theme.background, 82),
  'pine-light': mix(pine, white, 46),
  'pine-deep': mix(pine, theme.ink, 64),
  'gold-light': mix(gold, white, 52),
  ice: mix(blue, white, 22),
  'ice-deep': mix(blue, theme.ink, 48),
};

function readSvg(file) {
  const markup = readFileSync(new URL(`${file}.svg`, source), 'utf8').trim();
  const svg = markup.match(/^<svg\b([^>]*)>([\s\S]*)<\/svg>$/);
  if (!svg) throw new Error(`Invalid SVG root in ${file}.svg`);
  const [, attributes, content] = svg;
  const width = Number(attributes.match(/\bwidth="(\d+)"/)?.[1]);
  const height = Number(attributes.match(/\bheight="(\d+)"/)?.[1]);
  if (!width || !height) throw new Error(`Missing SVG dimensions in ${file}.svg`);
  return { attributes, content, width, height };
}

function prepareSprite({ key, file = key, x, y, color, symbol, pose, scale = 1 }) {
  const { attributes, content, width, height } = readSvg(file);
  const tokens = { ...palette };
  if (color !== undefined) {
    const accent = theme.giftColors[color];
    tokens.accent = accent;
    tokens['accent-light'] = mix(accent, white, 62);
    tokens['accent-deep'] = mix(accent, theme.ink, 48);
  }
  const root = attributes.replace(`width="${width}"`, `width="${width * scale}"`)
    .replace(`height="${height}"`, `height="${height * scale}"`).replace(' data-pose="idle"', '');
  let glyph = symbol && readSvg(`symbol-${symbol}`).content;
  if (glyph && file.startsWith('belt-')) {
    const outline = glyph.replace(/ stroke="currentColor"| stroke-width="[\d.]+"/g, '')
      .replace('<path ', `<path stroke="var(--ink, #422835)" stroke-width="${symbol === 'snowflake' ? 4.5 : 3.5}" `);
    glyph = outline + glyph;
  }
  let drawing = symbol
    ? content.replace(/(<svg data-symbol=""[^>]*>)[\s\S]*?(<\/svg>)/,
      (_, open, close) => `${open}${glyph}${close}`)
    : content;
  if (pose) {
    drawing = drawing.replace(/<style>[\s\S]*?<\/style>/, '')
      .replace(/<g data-action="(\w+)">([\s\S]*?)<\/g>/g,
        (_, action, body) => action === pose ? `<g>${body}</g>` : '');
  }
  // SVG ids are document-wide, so prefix local gradient ids before composing the sheet.
  drawing = drawing.replace(/id="([^"]+)"/g, `id="${key}-$1"`)
    .replace(/url\(#([^)]+)\)/g, `url(#${key}-$1)`)
    .replace(/var\(--([\w-]+), ([^)]+)\)/g, (_, token, fallback) => tokens[token] ?? fallback);
  return { width: width * scale, height: height * scale, markup: `<svg${root} x="${x}" y="${y}">${drawing}</svg>` };
}

const frames = {};
const artwork = sprites.map(sprite => {
  const { key, x, y } = sprite;
  const { width: w, height: h, markup } = prepareSprite(sprite);
  frames[key] = {
    frame: { x, y, w, h },
    rotated: false,
    trimmed: false,
    spriteSourceSize: { x: 0, y: 0, w, h },
    sourceSize: { w, h },
  };
  return markup;
});

const atlas = {
  frames,
  meta: {
    image: 'workshop.png',
    format: 'RGBA8888',
    size: { w: sheet.width, h: sheet.height },
    scale: '1',
  },
};
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.width}" height="${sheet.height}" viewBox="0 0 ${sheet.width} ${sheet.height}">
${artwork.join('\n')}
</svg>`;
const temp = mkdtempSync(join(tmpdir(), 'gift-jam-art-'));
try {
  const staged = join(temp, 'assets');
  mkdirSync(staged);
  const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
  const json = JSON.stringify(atlas, null, 2) + '\n';
  if (png.length + Buffer.byteLength(json) > 114762 + 150000) throw Error('Workshop atlas exceeds growth budget');
  writeFileSync(join(staged, 'workshop.png'), png);
  writeFileSync(join(staged, 'workshop.json'), json);
  copyFileSync(new URL('theme.json', out), join(staged, 'theme.json'));
  execFileSync(process.execPath, [fileURLToPath(new URL('check.mjs', import.meta.url)), staged], { stdio: 'inherit' });
  for (const name of ['workshop.png', 'workshop.json']) {
    copyFileSync(join(staged, name), new URL(name, out));
  }
  console.log(`Rendered ${sprites.length} frames at ${sheet.width}×${sheet.height}.`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
