import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";

const [red, blue, green, gold, purple] = [0, 1, 2, 3, 4];
const [top, right, bottom, left] = [0, 1, 2, 3];
const [horizontal, vertical] = [1, 2];

// Gift: [colour, x, y, width?, height?, axis?, occupied offsets?].
// Exit: [colour, side, offset, width?]. Row spaces are significant.
// The optional fourth array of level data gives the FIFO spawn placements.
const levels = [
  // Tutorial and first parking manoeuvres.
  ["Перший подарунок", ["....", "...."],
    [[red, 1, 1], [red, 0, 1]],
    [[red, right, 1]]],
  ["Дві стрічки", ["...", "..."],
    [[green, 0, 1], [gold, 2, 1]],
    [[green, bottom, 2], [gold, left, 0]]],
  ["Звільни дорогу", ["...", "..."],
    [[gold, 1, 0], [purple, 1, 1]],
    [[gold, bottom, 1], [purple, top, 1]]],
  ["Черга до ельфів", ["....", "...."],
    [[purple, 0, 0], [red, 2, 1]],
    [[purple, bottom, 2], [red, left, 0]]],
  ["За рогом", ["...", "...", "..."],
    [[red, 0, 2], [blue, 0, 1], [green, 0, 0]],
    [[red, left, 0], [blue, bottom, 1], [green, left, 2]]],
  // Larger parcels and tighter staging space.
  ["Велика коробка", ["...", "...", "..."],
    [[blue, 1, 1, 2, 2], [green, 0, 2], [gold, 2, 0]],
    [[blue, right, 0, 2], [green, left, 0], [gold, bottom, 2]]],
  ["Широкий спуск", ["....", "....", "...."],
    [[green, 1, 2, 2], [gold, 2, 0], [purple, 1, 0], [red, 0, 1]],
    [[green, top, 2, 2], [gold, left, 1], [purple, right, 0], [red, bottom, 1]]],
  ["Висока вежа", ["....", "....", "...."],
    [[gold, 2, 1, 1, 2], [purple, 1, 0, 1, 2], [red, 0, 1], [blue, 1, 2]],
    [[gold, left, 0, 2], [purple, bottom, 0, 2], [red, top, 3], [blue, bottom, 3]]],
  ["Довгий пакунок", ["....", "....", "...."],
    [[purple, 2, 1, 2, 2], [red, 0, 0], [blue, 1, 2], [green, 3, 0], [gold, 0, 1]],
    [[purple, top, 2, 2], [red, bottom, 1], [blue, bottom, 2], [green, bottom, 0], [gold, right, 2]]],
  ["Коробка під полицею", ["....", "....", "...."],
    [[red, 0, 1, 2, 2], [blue, 2, 1, 2], [green, 2, 2], [gold, 1, 0], [purple, 2, 0]],
    [[red, top, 2, 2], [blue, right, 0], [green, left, 2], [gold, top, 0], [purple, bottom, 1]]],
  ["Перепочинок біля саней", ["....", "....", "...."],
    [[blue, 1, 1, 2, 2], [green, 0, 0, 2], [gold, 2, 0], [purple, 3, 1]],
    [[blue, top, 2, 2], [green, top, 0, 2], [gold, right, 2], [purple, bottom, 2]]],
  ["Тримай місце", ["....", "....", "...."],
    [[green, 0, 0, 2], [gold, 2, 1, 2], [purple, 1, 1], [red, 0, 2], [blue, 3, 2]],
    [[green, bottom, 2, 2], [gold, right, 1], [purple, right, 0], [red, top, 3], [blue, top, 1]]],
  // Holes, recessed faces, and queued stock in the twist levels.
  ["Отвір у столі", [".....", "..#..", "....."],
    [[gold, 0, 0, 2, 2], [purple, 3, 1, 1, 2], [red, 2, 2], [blue, 0, 2], [green, 1, 2]],
    [[gold, left, 1, 2], [purple, bottom, 3], [red, top, 1], [blue, right, 1], [green, right, 2]],
    [[blue, 0, 2], [purple, 3, 1, 1, 2]]],
  ["Зрізані кути", [" ....", ".....", ".....", ".... "],
    [[purple, 4, 0, 1, 2], [red, 0, 3], [blue, 2, 1], [green, 3, 3], [gold, 1, 0], [purple, 2, 0]],
    [[purple, bottom, 0], [red, top, 1], [blue, bottom, 3], [green, right, 0], [gold, left, 2], [purple, left, 3]]],
  ["Вузький чи широкий", [".#..", "....", "....", "...."],
    [[red, 2, 2, 2, 2], [blue, 0, 0, 1, 2], [green, 0, 2], [gold, 1, 1], [purple, 1, 2], [red, 2, 0], [blue, 0, 3]],
    [[red, right, 0, 2], [blue, bottom, 1], [green, left, 1], [gold, left, 3], [purple, left, 0], [red, bottom, 0], [blue, right, 3]]],
  ["Під дзвіночком", [".....", "..#..", ".....", "....."],
    [[blue, 3, 2, 2, 2], [green, 0, 1, 1, 2], [gold, 3, 1], [purple, 1, 1], [red, 2, 2]],
    [[blue, left, 0, 2], [green, bottom, 0], [gold, right, 1, 2], [purple, right, 3], [red, top, 2]]],
  ["Край майстерні", [" ...", "....", "....", "... "],
    [[green, 0, 2, 2], [gold, 1, 3, 2], [purple, 0, 3], [red, 0, 1], [blue, 2, 1], [green, 2, 2]],
    [[green, left, 1], [gold, bottom, 1, 2], [purple, right, 2], [red, left, 2], [blue, top, 3], [green, top, 2]]],
  ["Між двома отворами", [".....", ".#.#.", "....."],
    [[gold, 0, 2, 2], [purple, 1, 0], [red, 0, 0], [blue, 2, 2], [green, 4, 0], [gold, 3, 2]],
    [[gold, bottom, 1, 2], [purple, top, 0], [red, left, 1], [blue, right, 0, 2], [green, bottom, 3], [gold, left, 0]]],
  ["Запас зі складу", ["....", ".#..", "....", "... "],
    [[purple, 1, 2, 2, 2], [red, 2, 1, 2], [blue, 0, 2], [green, 1, 0], [gold, 0, 3]],
    [[purple, left, 2, 2], [red, right, 2], [blue, right, 3], [green, left, 0], [gold, top, 1]],
    [[purple, 0, 3], [purple, 0, 3]]],
  ["Довга зміна", ["....", ".#..", "....", "... "],
    [[red, 1, 2, 1, 2], [blue, 2, 1, 2], [green, 0, 1], [gold, 2, 2], [purple, 3, 0], [red, 1, 0], [blue, 0, 0]],
    [[red, right, 1, 2], [blue, bottom, 0, 2], [green, top, 0], [gold, left, 2], [purple, left, 0], [red, left, 3], [blue, left, 1]]],
  // Split, L-shaped and plus-shaped tables.
  ["Два острівці", [".. ..", ".. ..", ".. ..", ".. .."],
    [[blue, 1, 0, 1, 2], [green, 3, 0, 1, 2], [gold, 4, 3], [purple, 4, 1], [red, 0, 3], [blue, 4, 0]],
    [[blue, top, 0], [green, right, 2, 2], [gold, top, 4], [purple, right, 0], [red, left, 1, 2], [blue, bottom, 3, 2]]],
  ["Стіл літерою Г", ["..  ", "..  ", "..  ", "....", "...."],
    [[green, 0, 2, 2, 2, undefined, [[0, 0], [0, 1], [1, 1]]], [gold, 3, 3, 1, 2], [purple, 0, 4], [red, 0, 1], [blue, 2, 3], [green, 1, 0]],
    [[green, bottom, 2, 2], [gold, left, 3, 2], [purple, top, 3], [red, left, 0], [blue, bottom, 0], [green, left, 1]]],
  ["Перехрестя", ["  .  ", "  .  ", ".....", "  .  ", "  .  "],
    [[gold, 2, 1], [purple, 1, 2], [red, 2, 3], [blue, 2, 2], [green, 0, 2], [gold, 3, 2]],
    [[gold, left, 4], [purple, top, 3], [red, top, 2], [blue, bottom, 2], [green, left, 1], [gold, top, 4]]],
  // Axis-locked parcels and mixed-mechanic finales.
  ["Тільки по рейках", ["....", "....", "...."],
    [[purple, 1, 1, 1, 2, horizontal], [red, 0, 0, 2, 1, vertical], [blue, 2, 1], [green, 0, 1], [gold, 2, 2], [purple, 2, 0]],
    [[purple, left, 1, 2], [red, bottom, 0, 2], [blue, right, 0], [green, right, 1], [gold, top, 1], [purple, top, 3]]],
  ["Верхній і нижній цехи", [".... ", ".... ", "     ", " ....", " ...."],
    [[red, 1, 0, 2, 2, horizontal], [blue, 1, 3, 2, 1, vertical], [green, 1, 4], [gold, 3, 4], [purple, 3, 3], [red, 2, 4], [blue, 4, 3]],
    [[red, left, 0, 2], [blue, bottom, 1, 2], [green, left, 3], [gold, left, 4], [purple, bottom, 4], [red, right, 4], [blue, bottom, 3]]],
  ["Підміна в майстерні", ["   ..", "...  ", ".....", "..#.."],
    [[blue, 1, 1, 2, 2, horizontal], [green, 0, 2, 1, 1, vertical], [gold, 3, 2], [purple, 3, 0], [red, 0, 3], [blue, 3, 3], [green, 4, 3]],
    [[blue, left, 1, 2], [green, bottom, 0], [gold, bottom, 3], [purple, left, 0], [red, left, 3], [blue, top, 1], [green, top, 2]],
    [[red, 0, 3], [green, 0, 2, 1, 1, vertical]]],
  ["Широке перехрестя", [" .. ", "....", "....", " .. "],
    [[green, 2, 1, 2, 2, horizontal, [[0, 0], [0, 1], [1, 1]]], [gold, 1, 3, 2, 1, vertical], [purple, 1, 2], [red, 1, 0], [blue, 0, 1], [green, 1, 1], [gold, 0, 2]],
    [[green, left, 1, 2], [gold, bottom, 1, 2], [purple, right, 1, 2], [red, top, 0], [blue, left, 0], [green, right, 3], [gold, bottom, 3]]],
  ["Вечірні збори", ["... ", "....", ".#..", "...."],
    [[gold, 1, 0, 2, 2, horizontal], [purple, 3, 2, 1, 2, vertical], [red, 0, 2], [blue, 2, 2], [green, 0, 1], [gold, 2, 3], [purple, 0, 0]],
    [[gold, left, 0, 2], [purple, top, 3], [red, top, 2], [blue, bottom, 3], [green, top, 1], [gold, bottom, 1]]],
  ["Останній перепочинок", ["..  ...", "... ...", "... ...", "...  .."],
    [[purple, 0, 1, 2, 2, horizontal], [red, 0, 0, 2, 1, vertical], [blue, 6, 2], [green, 4, 1], [gold, 6, 0], [purple, 4, 2], [red, 5, 3]],
    [[purple, left, 1, 2], [red, top, 0, 2], [blue, top, 6], [green, right, 0], [gold, right, 2], [purple, bottom, 6], [red, top, 5]]],
  ["Сани вирушають", ["....   ", "....   ", "....   ", "    .#.", "    .#.", "    ..."],
    [[red, 1, 1, 2, 2, horizontal], [blue, 0, 0, 2, 1, vertical], [green, 4, 4], [gold, 6, 3], [purple, 6, 4], [red, 4, 3], [blue, 5, 5]],
    [[red, left, 1, 2], [blue, bottom, 0, 2], [green, top, 6], [gold, left, 5], [purple, bottom, 5], [red, bottom, 4], [blue, left, 4]],
    [[blue, 0, 0, 2, 1, vertical], [green, 4, 4]]],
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
  const timeLimit = level.id === 1 ? 0 : Math.max(level.id <= 5 ? 40 : 0, 9 * solution.length + 10);
  const game = createGame({ ...level, timeLimit });
  for (const move of solution) {
    if (game.apply(move).blocked) throw new Error(`${label} has a blocked solution move`);
  }
  if (game.state().remaining.some(count => count > 0)) throw new Error(`${label} replay failed`);
  return { timeLimit, solution };
}

const campaign = levels.map(([name, grid, placements, belts, queue], index) => {
  const id = index + 1;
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
