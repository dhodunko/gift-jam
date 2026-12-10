export const sheet = { width: 1024, height: 1024 };
export const colors = [
  { name: 'Red', symbol: 'star' },
  { name: 'Blue', symbol: 'snowflake' },
  { name: 'Green', symbol: 'bell' },
  { name: 'Gold', symbol: 'tree' },
  { name: 'Purple', symbol: 'heart' },
];

export const sprites = [
  ...colors.flatMap(({ symbol }, color) => [
    { key: `gift-${color}`, file: 'gift', x: 4 + color * 68, y: 4, color, symbol },
    { key: `belt-${color}-1`, file: 'belt-narrow', scale: 3, x: 4 + color * 196, y: 820, color, symbol },
    {
      key: `belt-${color}-2`, file: 'belt-wide',
      scale: 3, x: color === 4 ? 4 : 516, y: color === 4 ? 620 : 4 + color * 196, color, symbol,
    },
  ]),
  ...['idle', 'pack', 'cheer'].map((pose, index) => ({
    key: `elf-${pose}`, file: 'elf', x: 4 + index * 68, y: 312, pose,
  })),
  { key: 'santa', x: 208, y: 312 },
  { key: 'reindeer', x: 292, y: 312 },
  { key: 'snowman', x: 376, y: 312 },
  { key: 'tile', x: 344, y: 4 },
  { key: 'hole', x: 412, y: 4 },
  { key: 'spark', x: 344, y: 72 },
  { key: 'snow', x: 380, y: 72 },
  { key: 'star', x: 416, y: 72 },
  { key: 'coin', x: 268, y: 208 },
  { key: 'button-primary', x: 324, y: 208 },
  { key: 'button-secondary', x: 324, y: 260 },
  { key: 'logo', x: 4, y: 400 },
  { key: 'sleigh', x: 232, y: 400 },
  { key: 'sleigh-0', scale: 2, x: 4, y: 516, color: 0 },
  { key: 'sleigh-1', scale: 2, x: 202, y: 516, color: 2 },
  { key: 'sack-0', scale: 2, x: 396, y: 516, color: 0 },
  { key: 'sack-1', scale: 2, x: 396, y: 634, color: 1 },
  { key: 'tree', x: 380, y: 400 },
];
