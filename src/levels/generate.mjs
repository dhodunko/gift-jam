import { writeFileSync } from "node:fs";

const [red, blue, green, gold, purple] = [0, 1, 2, 3, 4];
const [top, right, bottom, left] = [0, 1, 2, 3];
const [horizontal, vertical] = [1, 2];

// Gift: [color, x, y, width?, height?, axis?]. Exit: [color, side, offset, width?].
// Row spaces are significant. A move such as 1R3 drags gift 1 three steps right.
// A twist adds a spawn queue and its own route after the base route.
const levels = [
  // 1–5: straightforward deliveries, blocked lanes and a first turn.
  ["Перший подарунок", ["....", "....", "...."],
    [[red, 1, 1], [red, 0, 1]],
    [[red, right, 1]], "1R3 2R4"],
  ["Дві стрічки", ["....", "....", "...."],
    [[red, 1, 1], [blue, 2, 0]],
    [[red, left, 1], [blue, bottom, 2]], "1L2 2D3"],
  ["Звільни дорогу", ["....", "....", "...."],
    [[red, 0, 1], [blue, 2, 1]],
    [[red, right, 1], [blue, left, 0]], "2U1 2L3 1R4"],
  ["Черга до ельфів", ["....", "....", "....", "...."],
    [[red, 0, 1], [blue, 2, 1], [green, 2, 2], [gold, 3, 2]],
    [[red, right, 1], [blue, bottom, 2], [green, right, 2], [gold, top, 3]], "4U3 3R2 2D3 1R4"],
  ["За рогом", [".....", ".....", "....."],
    [[red, 1, 1], [blue, 2, 2], [green, 3, 1]],
    [[red, right, 0], [blue, bottom, 2], [green, right, 1]], "1U1 1R4 2D1 3R2"],

  // 6–12: larger footprints and conveying gifts in the right order.
  ["Велика коробка", ["....", "....", "...."],
    [[red, 1, 0, 2, 2], [blue, 3, 2], [green, 0, 0]],
    [[red, bottom, 1, 2], [blue, left, 0], [green, right, 0]], "1D2 3R4 2U2 2L4"],
  ["Широкий спуск", ["....", "....", "....", "...."],
    [[red, 1, 2, 2], [blue, 2, 1], [green, 3, 3]],
    [[red, bottom, 1, 2], [blue, top, 3], [green, right, 1]], "1D2 2R1 2U2 3U2 3R1"],
  ["Висока вежа", ["....", "....", "....", "...."],
    [[red, 3, 0, 1, 2], [blue, 0, 0], [green, 3, 2], [gold, 1, 3]],
    [[red, top, 3], [blue, top, 0], [green, left, 1], [gold, bottom, 1]], "1U1 2U1 3U1 3L4 4D1"],
  ["Довгий пакунок", [".....", ".....", "....."],
    [[red, 3, 0, 2], [blue, 4, 1, 1, 2], [green, 1, 0], [gold, 2, 2]],
    [[red, top, 3, 2], [blue, bottom, 4], [green, left, 2], [gold, bottom, 0]], "1U1 2D1 3D2 3L2 4L2 4D1"],
  ["Коробка під полицею", ["....", "....", "....", "...."],
    [[red, 2, 0, 2, 2], [blue, 1, 0, 1, 2], [green, 0, 0], [gold, 2, 2]],
    [[red, right, 1, 2], [blue, bottom, 1], [green, right, 0], [gold, left, 0]], "2D3 4L1 1D1 1R1 3R4 4U2 4L2"],
  ["Перепочинок біля саней", [".....", ".....", "....."],
    [[red, 0, 0, 1, 2], [blue, 1, 2], [green, 1, 0], [gold, 4, 1]],
    [[red, left, 0, 2], [blue, top, 1], [green, right, 0], [gold, left, 2]], "1L1 3R4 2U3 4D1 4L5"],
  ["Тримай місце", ["....", "....", "....", "...."],
    [[red, 0, 2, 2], [blue, 3, 1, 1, 2], [green, 1, 3], [gold, 0, 0]],
    [[red, bottom, 0, 2], [blue, top, 1], [green, top, 2], [gold, right, 0]], "3R1 1D2 2L2 2U2 3U4 4R4"],

  // 13–20: holes, inset conveyors and narrow or wide exits.
  ["Отвір у столі", [".....", "..#..", "....."],
    [[red, 3, 1, 1, 2], [blue, 4, 1], [green, 0, 2], [gold, 0, 1]],
    [[red, top, 3], [blue, top, 4], [green, right, 2], [gold, top, 2]], "1U2 2U2 3R5 4U1 4R2 4U1",
    [[green, 0, 2], [red, 3, 1, 1, 2]], "1U2 2U2 3R5 4U1 4R2 4U1 6U2 5R5"],
  ["Зрізані кути", [" ....", ".....", ".....", ".... "],
    [[red, 2, 1, 2], [blue, 1, 1, 1, 2], [green, 0, 3], [gold, 2, 3]],
    [[red, top, 1, 2], [blue, bottom, 0], [green, left, 3], [gold, bottom, 3]], "2L1 1L1 1U2 3L1 2D2 4R1 4D1"],
  ["Вузький чи широкий", [".#..", "....", "....", "...."],
    [[red, 0, 1, 2], [blue, 3, 0, 1, 2], [green, 0, 0], [gold, 3, 3], [red, 1, 3]],
    [[red, top, 0], [red, top, 2, 2], [blue, left, 2, 2], [green, right, 3], [gold, left, 3]], "5R1 5U4 4L4 2D2 1R2 1U2 2L4 3D3 3R4"],
  ["Під дзвіночком", [".....", "..#..", ".....", "....."],
    [[red, 0, 0, 1, 2], [blue, 0, 2], [green, 2, 3], [gold, 3, 1]],
    [[red, left, 0, 2], [blue, left, 2], [green, bottom, 1], [gold, bottom, 4]], "1L1 2L1 3L1 3D1 4R1 4D3"],
  ["Край майстерні", [" ...", "....", "....", "... "],
    [[red, 0, 2, 2], [blue, 2, 0, 1, 2], [green, 1, 3], [gold, 2, 2]],
    [[red, right, 1], [blue, bottom, 2], [green, left, 1], [gold, top, 0]], "1U1 4L2 2D3 1R3 3U2 3L2 4U2"],
  ["Між двома отворами", [".....", ".#.#.", "....."],
    [[red, 1, 0, 2], [blue, 4, 1, 1, 2], [green, 3, 2], [gold, 2, 1]],
    [[red, top, 3, 2], [blue, right, 1, 2], [green, bottom, 2], [gold, bottom, 4]], "1R2 1U1 2R1 3L1 3D1 4U1 4R2 4D3"],
  ["Запас зі складу", [".....", "..#..", ".....", ".... "],
    [[red, 0, 1, 2], [blue, 1, 2, 1, 2], [green, 0, 2], [gold, 2, 3]],
    [[red, left, 1], [blue, bottom, 1], [green, right, 2], [gold, right, 0]], "1L1 2D1 3R5 4L1 4U3 4R4",
    [[blue, 1, 2, 1, 2], [red, 0, 1, 2]], "1L1 2D1 4R1 4U3 4R2 5D1 3R5 6L1"],
  ["Довга зміна", ["....", ".#..", "....", "... "],
    [[red, 1, 2, 2], [blue, 0, 2, 1, 2], [green, 0, 0], [gold, 3, 0]],
    [[red, top, 2, 2], [blue, left, 0, 2], [green, left, 3], [gold, top, 1]], "1R1 4L2 1U3 4U1 3R2 2U2 2L1 3D3 3L3"],

  // 21–27: split, L-shaped and plus-shaped boards, followed by axis locks.
  ["Два острівці", ["... ...", "... ...", "... ...", "... ..."],
    [[red, 0, 0, 2], [blue, 2, 1, 1, 2], [green, 2, 0], [gold, 6, 3], [purple, 4, 3]],
    [[red, left, 2], [blue, bottom, 2], [green, bottom, 0], [gold, right, 1], [purple, bottom, 4]], "1D2 1L1 2D2 3L2 3D4 4U2 4R1 5D1"],
  ["Стіл літерою Г", ["..   ", "..   ", "..   ", ".....", "....."],
    [[red, 0, 1, 2], [blue, 3, 3, 1, 2], [green, 1, 2], [gold, 0, 4], [purple, 1, 4]],
    [[red, left, 1], [blue, right, 1, 2], [green, bottom, 1], [gold, top, 3], [purple, left, 4]], "1L1 4U1 5L2 3D3 2L2 2U2 2R1 4R3 4U1"],
  ["Перехрестя", ["  .  ", "  .  ", ".....", "  .  ", "  .  "],
    [[red, 2, 0], [blue, 4, 2], [green, 0, 2], [gold, 2, 2]],
    [[red, top, 4], [blue, bottom, 0], [green, bottom, 3], [gold, top, 1]], "4L1 4U1 3R3 3D1 2L4 1D2 1R2 1U1 2D1"],
  ["Тільки по рейках", ["....", "....", "...."],
    [[red, 1, 2, 2, 1, horizontal], [blue, 2, 0, 1, 2, vertical], [green, 1, 1], [gold, 3, 2], [purple, 3, 1]],
    [[red, right, 2], [blue, bottom, 2], [green, top, 0], [gold, top, 3], [purple, left, 0]], "1L1 2D2 3L1 3U2 5U1 5L4 4U3 1R3"],
  ["Верхній і нижній цехи", ["..... ", "..... ", "      ", " .....", " ....."],
    [[red, 1, 0, 2, 1, horizontal], [blue, 2, 3, 1, 2, vertical], [green, 3, 0, 2], [gold, 4, 1], [purple, 1, 1], [red, 2, 1]],
    [[red, right, 0], [blue, bottom, 2], [green, right, 1], [gold, top, 3], [purple, top, 1], [red, bottom, 0]], "1L1 2D1 6U1 4L2 3D1 3R1 4R1 4U2 6R3 1R4 5U2"],
  ["Підміна в майстерні", ["   ..", "...  ", ".....", "..#.."],
    [[red, 3, 0, 2, 1, horizontal], [blue, 0, 1, 1, 2, vertical], [green, 3, 2], [gold, 1, 3], [purple, 0, 3]],
    [[red, right, 0], [blue, top, 0], [green, right, 2], [gold, bottom, 0], [purple, bottom, 4]], "1R1 2U1 3R2 5U1 4L1 4D1 5R4 5D2",
    [[blue, 0, 1, 1, 2, vertical], [red, 3, 0, 2, 1, horizontal]], "1R1 2U1 3R2 6U1 5U1 4L1 4D1 5R4 5D2 7R1"],
  ["Широке перехрестя", [" .. ", "....", "....", " .. "],
    [[red, 1, 2, 2, 2], [blue, 0, 1, 1, 2, vertical], [green, 2, 0], [gold, 1, 0], [purple, 2, 1]],
    [[red, right, 1, 2], [blue, top, 0], [green, bottom, 1], [gold, left, 2], [purple, bottom, 0]], "2U1 5L2 1U1 1R2 4D2 3L1 4L2 3D4 5D2"],

  // 28–30: mixed mechanics, a short breather and a two-part finale.
  ["Вечірні збори", ["... ", "....", ".#..", "...."],
    [[red, 0, 3, 2, 1, horizontal], [blue, 2, 1, 1, 2, vertical], [green, 3, 3], [gold, 0, 0], [purple, 1, 0]],
    [[red, right, 3], [blue, top, 2], [green, top, 1], [gold, bottom, 2], [purple, right, 2]], "2U2 3U2 1R3 3L2 5R1 3U2 5D2 4R2 5R2 4D4"],
  ["Останній перепочинок", ["..  ...", "... ...", "... ...", "...  .."],
    [[red, 0, 0, 2], [blue, 6, 2, 1, 1, horizontal], [green, 2, 1, 1, 1, vertical], [gold, 4, 2], [purple, 2, 2]],
    [[red, left, 0], [blue, right, 2], [green, bottom, 2], [gold, bottom, 6], [purple, top, 2]], "1L1 2R1 4R2 4D2 5L1 3D3 5R1 5U2"],
  ["Сани вирушають", ["....   ", "....   ", "....   ", "    .#.", "    .#.", "    ..."],
    [[red, 0, 1, 2, 1, horizontal], [blue, 3, 1, 1, 2, vertical], [green, 1, 0], [gold, 2, 0], [purple, 2, 2], [purple, 4, 3]],
    [[red, right, 1], [blue, bottom, 3], [green, right, 2], [gold, bottom, 2], [purple, bottom, 1], [purple, top, 6]], "2D1 1R3 5L1 4D3 5D1 3D2 3R3 6D2 6R2 6U3",
    [[blue, 3, 1, 1, 2, vertical], [red, 0, 1, 2, 1, horizontal]], "2D1 5L1 4D3 5D1 6D2 6R2 6U3 7D1 1R3 8R3 3D2 3R3"],
];

const directions = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] };

function makeGift([color, x, y, w = 1, h = 1, axis], id) {
  return { id, color, x, y, w, h, ...(axis === undefined ? {} : { axis }) };
}

function readSolution(route) {
  return route.split(" ").map((move) => {
    const [, giftId, direction, steps] = /^(\d+)([LRUD])(\d+)$/.exec(move);
    const [dx, dy] = directions[direction];
    return { giftId: Number(giftId), dx, dy, steps: Number(steps) };
  });
}

function timer(id, moves) {
  if (id === 1) return 0;
  return Math.max(id <= 5 ? 40 : 0, 9 * moves + 10);
}

levels.forEach(([name, grid, placements, belts, route, queue, twistRoute], index) => {
  const id = index + 1;
  const gifts = placements.map((placement, i) => makeGift(placement, i + 1));
  const exits = belts.map(([color, side, offset, width = 1], i) => ({ id: i + 1, color, side, offset, width }));
  const solution = readSolution(route);
  const level = { id, name, grid, gifts, exits, timeLimit: timer(id, solution.length), solution };

  if (queue) {
    const spawns = queue.map((placement, i) => ({ gift: makeGift(placement, gifts.length + i + 1) }));
    const totals = [0, 0, 0, 0, 0];
    for (const { color } of gifts) totals[color]++;
    for (const { gift: { color } } of spawns) totals[color]++;
    const goals = totals.flatMap((count, color) => count ? [{ color, count }] : []);
    const twistSolution = readSolution(twistRoute);
    level.twist = { goals, spawns, timeLimit: timer(id, twistSolution.length), solution: twistSolution };
  }

  const filename = `level-${String(id).padStart(2, "0")}.json`;
  writeFileSync(new URL(`../../levels/${filename}`, import.meta.url), JSON.stringify(level, null, 2) + "\n");
});
