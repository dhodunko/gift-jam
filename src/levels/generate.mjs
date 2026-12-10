import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";

const strings = JSON.parse(readFileSync(new URL("../i18n/locales/uk.json", import.meta.url), "utf8"));

const [red, blue, green, gold, purple] = [0, 1, 2, 3, 4];
const [top, right, bottom, left] = [0, 1, 2, 3];
const [horizontal, vertical] = [1, 2];

// The first two cells describe the spine and the third attaches at one end.
// A three-cell elbow has four distinct silhouettes, each with two spine descriptions.
const leftSpineTop = [[0, 0], [0, 1], [1, 0]];
const leftSpineBottom = [[0, 0], [0, 1], [1, 1]];
const rightSpineTop = [[1, 0], [1, 1], [0, 0]];
const rightSpineBottom = [[1, 0], [1, 1], [0, 1]];
const topSpineLeft = [[0, 0], [1, 0], [0, 1]];
const topSpineRight = [[0, 0], [1, 0], [1, 1]];
const bottomSpineLeft = [[0, 1], [1, 1], [0, 0]];
const bottomSpineRight = [[0, 1], [1, 1], [1, 0]];
const plus = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]];

// Gift: [colour, x, y, width?, height?, axis?, occupied offsets?].
// Exit: [colour, side, offset, width?]. Row spaces are significant.
// The optional fourth array of level data gives the FIFO spawn placements.
const levels = [
  // Straight deliveries first, then parking puzzles.
  [["...."],
    [[red, 3, 0], [red, 0, 0, 2]],
    [[red, right, 0]]],
  [["...", "..."],
    [[green, 2, 1], [gold, 0, 0, 2], [gold, 0, 1, 2]],
    [[green, bottom, 2], [gold, left, 0, 2]]],
  [["..", ".."],
    [[gold, 1, 1], [gold, 1, 0], [purple, 0, 0]],
    [[gold, bottom, 1], [purple, top, 0]]],
  [["....", "...."],
    [[purple, 0, 0], [red, 3, 0, 1, 2], [blue, 0, 1], [purple, 2, 0, 1, 2]],
    [[purple, bottom, 2], [red, bottom, 1], [blue, top, 0]]],
  [["...", "...", "..."],
    [[red, 0, 2], [blue, 0, 1], [green, 2, 0], [gold, 0, 0, 2], [blue, 2, 1, 1, 2]],
    [[red, left, 0], [blue, bottom, 1], [green, left, 2], [gold, right, 2]]],
  // Elbows and tighter staging space.
  [["...", "...", "..."],
    [[blue, 1, 1, 2, 2, undefined, leftSpineTop], [green, 0, 0, 2], [gold, 2, 0], [gold, 2, 2]],
    [[blue, right, 0, 2], [green, left, 0], [gold, bottom, 2]]],
  [["....", "....", "...."],
    [[green, 2, 1, 2, 2, undefined, leftSpineBottom], [gold, 2, 0, 2], [purple, 0, 0, 2], [red, 0, 1, 1, 2]],
    [[green, top, 2, 2], [gold, left, 1], [purple, right, 0], [red, bottom, 1]]],
  [["....", "....", "...."],
    [[gold, 2, 1, 2, 2, undefined, rightSpineTop], [purple, 1, 0, 1, 3], [red, 0, 1], [blue, 3, 0], [red, 0, 2]],
    [[gold, left, 0, 2], [purple, bottom, 1], [red, top, 3], [blue, bottom, 3]]],
  [["....", "....", "...."],
    [[purple, 0, 1, 2, 2, undefined, rightSpineBottom], [red, 0, 0], [blue, 3, 1, 1, 2], [green, 3, 0], [gold, 0, 1], [purple, 2, 2]],
    [[purple, top, 2, 2], [red, top, 0], [blue, bottom, 2], [green, bottom, 0], [gold, bottom, 1]]],
  [["....", "....", "...."],
    [[red, 0, 1, 2, 2, undefined, topSpineLeft], [blue, 1, 0, 2, 2, undefined, topSpineRight], [green, 2, 2], [gold, 1, 2], [purple, 3, 1]],
    [[red, top, 0, 2], [blue, left, 0, 2], [green, left, 2], [gold, bottom, 3], [purple, bottom, 1]]],
  [["....", "....", "...."],
    [[blue, 1, 1, 2, 2, undefined, bottomSpineLeft], [green, 0, 0, 2], [gold, 2, 0], [purple, 3, 1], [red, 0, 1, 1, 2]],
    [[blue, right, 1, 2], [green, top, 0, 2], [gold, bottom, 3], [purple, bottom, 2], [red, top, 3]]],
  [["....", "....", "...."],
    [[green, 0, 0, 2, 2, undefined, bottomSpineRight], [gold, 2, 1, 2], [purple, 1, 2], [red, 0, 2], [blue, 3, 2], [gold, 3, 0]],
    [[green, bottom, 2, 2], [gold, right, 1], [purple, right, 0], [red, top, 3], [blue, top, 1]]],
  // Plus parcels, holes, recessed faces, and queued stock in the twist levels.
  [["....", "....", "....", ".#.."],
    [[gold, 0, 0, 3, 3, undefined, plus], [purple, 3, 1, 1, 2], [red, 2, 2], [blue, 0, 2], [green, 2, 3], [blue, 0, 3]],
    [[gold, left, 0, 3], [purple, bottom, 3], [red, top, 1], [blue, right, 1], [green, right, 2]],
    [[gold, 1, 0, 3, 3, undefined, plus], [red, 0, 3]]],
  [[" ....", ".....", ".....", ".... "],
    [[purple, 4, 0, 1, 3], [red, 0, 3, 3], [blue, 2, 1, 1, 2], [green, 3, 3], [gold, 3, 0], [purple, 2, 0], [purple, 0, 1, 1, 2]],
    [[purple, bottom, 0], [red, left, 3], [blue, bottom, 3], [green, right, 0], [gold, top, 0]]],
  [[".#..", "....", "....", "...."],
    [[red, 2, 2, 2, 2], [blue, 0, 0, 1, 2], [green, 1, 1], [gold, 2, 1], [purple, 1, 2], [red, 2, 0], [blue, 0, 3], [red, 1, 3]],
    [[red, right, 0, 2], [blue, bottom, 1], [green, left, 1], [gold, left, 3], [purple, left, 0], [red, bottom, 0]]],
  [[".....", ".....", ".....", "...#."],
    [[blue, 0, 0, 3, 3, undefined, plus], [green, 4, 0, 1, 2], [gold, 3, 1], [purple, 3, 2, 2], [red, 2, 2], [green, 2, 3], [purple, 2, 0, 2]],
    [[blue, left, 0, 3], [green, bottom, 1], [gold, top, 0], [purple, right, 0], [red, bottom, 2]]],
  [[" ...", "....", "....", "... "],
    [[green, 0, 2, 2, 2, undefined, rightSpineTop], [gold, 2, 0, 2], [purple, 0, 3], [red, 0, 1], [blue, 1, 1], [green, 2, 2, 1, 2]],
    [[green, right, 1, 2], [gold, bottom, 1, 2], [purple, left, 2], [red, top, 2], [blue, top, 3]]],
  [[".....", ".#.#.", "....."],
    [[gold, 0, 0, 4], [purple, 1, 2], [red, 4, 1], [blue, 2, 2], [green, 4, 0], [gold, 3, 2, 2]],
    [[gold, bottom, 1, 2], [purple, top, 0], [red, left, 1], [blue, right, 0, 2], [green, bottom, 3], [gold, left, 0]]],
  [["....", "....", "....", "...#"],
    [[purple, 0, 0, 3, 3, undefined, plus], [red, 1, 3, 2], [blue, 0, 2], [green, 3, 0], [gold, 0, 3], [gold, 0, 0]],
    [[purple, top, 1, 3], [red, right, 2], [blue, left, 2], [green, left, 0], [gold, right, 1]],
    [[red, 0, 1], [green, 2, 2]]],
  [["....", ".#..", "....", "... "],
    [[red, 1, 2, 1, 2], [blue, 2, 1, 2], [green, 0, 1], [gold, 2, 2, 2], [purple, 3, 0], [red, 1, 0], [blue, 0, 0]],
    [[red, right, 1, 2], [blue, bottom, 0, 2], [green, top, 0], [gold, left, 2], [purple, left, 0], [red, left, 3]]],
  // Split, L-shaped and plus-shaped tables.
  [[".. ..", ".. ..", ".. ..", ".. .."],
    [[blue, 1, 0, 1, 2], [green, 3, 0, 1, 2], [gold, 4, 2, 1, 2], [purple, 4, 1], [red, 1, 2], [blue, 4, 0], [blue, 0, 0, 1, 3]],
    [[blue, bottom, 3], [green, right, 2, 2], [gold, top, 4], [purple, right, 0], [red, left, 3], [blue, top, 0]]],
  [["..  ", "..  ", "..  ", "....", "...."],
    [[green, 0, 2, 2, 2, undefined, leftSpineBottom], [gold, 3, 3, 1, 2], [purple, 0, 4], [red, 0, 1], [blue, 2, 3], [green, 1, 0], [green, 1, 2]],
    [[green, bottom, 1, 2], [gold, left, 3, 2], [purple, top, 3], [red, left, 0], [blue, bottom, 0], [green, left, 1]]],
  [["  .  ", "  .  ", ".....", "  .  ", "  .  "],
    [[gold, 2, 4], [purple, 4, 2], [red, 2, 3], [blue, 2, 2], [green, 0, 2], [gold, 3, 2], [green, 2, 0]],
    [[gold, top, 4], [purple, top, 3], [red, bottom, 3], [blue, bottom, 2], [green, left, 1]]],
  // Axis-locked parcels and mixed-mechanic finales.
  [["....", "....", "...."],
    [[purple, 1, 1, 1, 2, horizontal], [red, 0, 0, 2, 1, vertical], [blue, 2, 1, 2], [green, 0, 1], [gold, 2, 2], [purple, 2, 0]],
    [[purple, left, 1, 2], [red, bottom, 0, 2], [blue, right, 0], [green, right, 1], [gold, top, 1], [purple, top, 3]]],
  [[".... ", ".... ", "     ", " ....", " ...."],
    [[red, 1, 0, 2, 2, horizontal, rightSpineBottom], [blue, 1, 3, 2, 1, vertical], [green, 1, 4], [gold, 3, 4], [purple, 3, 3], [red, 2, 4], [blue, 4, 3], [blue, 3, 0, 1, 2]],
    [[red, left, 0, 2], [blue, bottom, 1, 2], [green, left, 3], [gold, left, 4], [purple, bottom, 4], [red, right, 4], [blue, bottom, 0]]],
  [["   ..", "...  ", ".....", "..#.."],
    [[blue, 1, 1, 2, 2, horizontal, topSpineLeft], [green, 0, 2, 1, 1, vertical], [gold, 3, 2], [purple, 3, 0], [red, 0, 3], [blue, 3, 3], [green, 4, 3], [green, 2, 2]],
    [[blue, left, 1, 2], [green, bottom, 0], [gold, bottom, 3], [purple, left, 0], [red, left, 3]],
    [[red, 0, 3], [green, 0, 2, 1, 1, vertical]]],
  [[" .. ", "....", "....", " .. "],
    [[green, 2, 1, 2, 2, horizontal, leftSpineBottom], [gold, 1, 3, 2, 1, vertical], [purple, 1, 2], [red, 1, 0], [blue, 0, 1], [green, 1, 1], [gold, 0, 2]],
    [[green, left, 1, 2], [gold, bottom, 1, 2], [purple, right, 1, 2], [red, top, 0], [blue, left, 0], [green, right, 3], [gold, bottom, 3]]],
  [["....", "....", "....", "#..."],
    [[gold, 1, 0, 3, 3, horizontal, plus], [purple, 1, 2, 1, 1, vertical], [red, 0, 2], [blue, 3, 3], [green, 3, 0], [gold, 2, 3], [purple, 0, 0], [green, 3, 2]],
    [[gold, right, 0, 3], [purple, top, 3], [red, top, 2], [blue, bottom, 3], [green, top, 1], [purple, bottom, 1]]],
  [["..  ...", "... ...", "... ...", "...  .."],
    [[purple, 0, 1, 2, 2, horizontal], [red, 0, 0, 2, 1, vertical], [blue, 6, 1, 1, 3], [green, 4, 1], [gold, 6, 0], [purple, 2, 1, 1, 2], [red, 5, 3], [gold, 4, 2, 2]],
    [[purple, left, 1, 2], [red, top, 0, 2], [blue, top, 6], [green, right, 0], [gold, right, 2], [red, top, 5]]],
  [["..     ", "....   ", "..     ", "    .#.", "    .#.", "    ..."],
    [[red, 1, 1, 2, 2, horizontal, leftSpineTop], [blue, 0, 0, 2, 1, vertical], [green, 4, 4], [gold, 6, 3], [purple, 6, 4], [red, 4, 3], [blue, 5, 5], [purple, 4, 5]],
    [[red, left, 1, 2], [blue, bottom, 0, 2], [green, top, 6], [gold, left, 5], [purple, bottom, 5], [red, bottom, 4], [blue, left, 4]],
    [[blue, 4, 4], [blue, 4, 4]]],
];

// Use the same TypeScript solver as the game, without writing a build artifact.
const solver = buildSync({
  entryPoints: [fileURLToPath(new URL("../core/index.ts", import.meta.url))],
  bundle: true, platform: "node", format: "esm", write: false,
}).outputFiles[0].text;
const { createGame, solve } = await import(`data:text/javascript;base64,${Buffer.from(solver).toString("base64")}`);

function makeGift([color, x, y, w = 1, h = 1, axis, footprint], id) {
  return {
    id, color, x, y, w, h,
    ...(axis === undefined ? {} : { axis }),
    ...(footprint ? { cells: footprint.map(([x, y]) => ({ x, y })) } : {}),
  };
}

function solveMode(level, label) {
  const solution = solve(level, 100_000);
  if (!solution) throw new Error(`${label} has no solution within the solver budget`);
  const moves = solution.length;
  const previousTimeLimit = Math.max(level.id <= 3 ? 40 : 0, 9 * moves + 10);
  const minimumTimeLimit = moves >= 3 ? 22 : 14;
  const timeLimit = level.id === 1 ? 0 : Math.max(minimumTimeLimit, Math.round(previousTimeLimit * 0.65));
  const game = createGame({ ...level, timeLimit });
  for (const move of solution) {
    if (game.apply(move).blocked) throw new Error(`${label} has a blocked solution move`);
  }
  if (game.state().remaining.some(count => count > 0)) throw new Error(`${label} replay failed`);
  return { timeLimit, solution };
}

const campaign = levels.map(([grid, placements, belts, queue], index) => {
  const id = index + 1;
  const name = strings[`level.name.${id}`];
  const gifts = placements.map((placement, i) => makeGift(placement, i + 1));
  const exits = belts.map(([color, side, offset, width = 1], i) => ({ id: i + 1, color, side, offset, width }));
  const level = { id, name, grid, gifts, exits, timeLimit: 0 };
  const solved = { ...level, ...solveMode(level, `Level ${id}`) };

  if (queue) {
    const spawns = queue.map((placement, i) => ({ gift: makeGift(placement, gifts.length + i + 1) }));
    const totals = [0, 0, 0, 0, 0];
    for (const { color } of gifts) totals[color]++;
    for (const { gift: { color } } of spawns) totals[color]++;
    const goals = totals.flatMap((count, color) => count ? [{ color, count }] : []);
    solved.twist = { goals, spawns, ...solveMode({ ...level, goals, spawns }, `Level ${id} twist`) };
  }
  return solved;
});

for (const level of campaign) {
  const filename = `level-${String(level.id).padStart(2, "0")}.json`;
  writeFileSync(new URL(`../../levels/${filename}`, import.meta.url), JSON.stringify(level, null, 2) + "\n");
}

const report = [
  "# Campaign density",
  "",
  "Fill counts only starting gift cells on playable tiles. Queued gifts count towards twist moves.",
  "",
  "Decision #33 sets each countdown to 65% of its previous value, rounded to whole seconds.",
  "The minimum is 22 s for routes of at least three moves and 14 s for shorter routes. Level 1 is untimed.",
  "",
  "| Level | Board (W×H) | Starting gifts | Fill | Optimal moves (base / twist) | Timer in seconds (base / twist) |",
  "| ---: | :---: | ---: | ---: | :---: | :---: |",
];
for (const { id, grid, gifts, solution, timeLimit, twist } of campaign) {
  const playable = grid.join("").split(".").length - 1;
  const occupied = gifts.reduce((count, gift) => count + (gift.cells?.length ?? gift.w * gift.h), 0);
  const moves = twist ? `${solution.length} / ${twist.solution.length}` : solution.length;
  const seconds = twist ? `${timeLimit} / ${twist.timeLimit}` : timeLimit;
  report.push(`| ${id} | ${grid[0].length}×${grid.length} | ${gifts.length} | ${(100 * occupied / playable).toFixed(1)}% | ${moves} | ${seconds} |`);
}
writeFileSync(new URL("./DENSITY.md", import.meta.url), report.join("\n") + "\n");
