import { writeFileSync } from "node:fs";

const [red, blue, green, gold, purple] = [0, 1, 2, 3, 4];
const [top, right, bottom, left] = [0, 1, 2, 3];
const [horizontal, vertical] = [1, 2];

// Gift: [color, x, y, width?, height?, axis?]. Exit: [color, side, offset, width?].
// Row strings preserve spaces, including padding at the right edge.
// Moves use one-based gift ids and the direction letters L, R, U and D.
const levels = [
  // 1–5: one drag, matching, clearing a conveyor lane, then making a turn.
  ["Перший подарунок", 0, ["....", "....", "...."],
    [[red, 1, 1]], [[red, right, 1]], "1R"],
  ["Дві стрічки", 35, ["....", "....", "....", "...."],
    [[red, 1, 1], [blue, 2, 0]], [[red, left, 1], [blue, bottom, 2]], "1L 2D"],
  ["Звільни дорогу", 40, [".....", ".....", ".....", "....."],
    [[red, 1, 1], [blue, 3, 1]], [[red, right, 1], [blue, top, 3]], "2U 1R"],
  ["Черга до ельфів", 50, [".....", ".....", ".....", ".....", "....."],
    [[red, 1, 2], [blue, 3, 2], [green, 3, 3]],
    [[red, right, 2], [blue, bottom, 3], [green, left, 3]], "3L 2D 1R"],
  ["За рогом", 45, ["....", "....", "....", "...."],
    [[red, 1, 1], [blue, 2, 2]], [[red, right, 0], [blue, bottom, 2]], "1U 1R 2D"],

  // 6–12: larger footprints, broad belts and using another gift as a stop.
  ["Велика коробка", 40, [".....", ".....", ".....", "....."],
    [[red, 0, 1, 2, 2], [blue, 3, 2]], [[red, right, 1, 2], [blue, bottom, 3]], "2D 1R"],
  ["Широкий спуск", 50, [".....", ".....", ".....", ".....", "....."],
    [[red, 1, 1, 2], [blue, 4, 3]], [[red, bottom, 3, 2], [blue, right, 3]], "1R 2R 1D"],
  ["Висока вежа", 55, [".....", ".....", ".....", ".....", "....."],
    [[red, 1, 2], [blue, 3, 1, 1, 2], [green, 3, 4], [gold, 0, 0]],
    [[red, right, 2], [blue, bottom, 3], [green, left, 4], [gold, top, 0]], "3L 2D 1R 4U"],
  ["Довгий пакунок", 50, ["......", "......", "......", "......"],
    [[red, 2, 1, 2], [blue, 4, 0, 1, 2]], [[red, bottom, 0, 2], [blue, right, 0, 2]], "1L 1D 2R"],
  ["Коробка під полицею", 65, [".....", ".....", ".....", ".....", "....."],
    [[red, 0, 2, 2, 2], [blue, 1, 0], [green, 4, 4]],
    [[red, right, 1, 2], [blue, left, 0], [green, bottom, 4]], "1U 1R 2L 3D"],
  ["Перепочинок біля саней", 45, ["......", "......", "......", "......"],
    [[red, 1, 1], [blue, 4, 1, 1, 2], [green, 2, 3]],
    [[red, right, 1], [blue, top, 4], [green, bottom, 2]], "2U 1R 3D"],
  ["Тримай місце", 75, [".....", ".....", ".....", ".....", "....."],
    [[red, 2, 2, 2], [blue, 0, 2], [green, 0, 4], [gold, 2, 0]],
    [[red, top, 1, 2], [blue, bottom, 0], [green, right, 4], [gold, left, 0]], "4L 1L 1U 3R 2D"],

  // 13–20: holes, inset faces and choosing between narrow and wide belts.
  ["Отвір у столі", 50, [".....", ".....", "...#.", ".....", "....."],
    [[red, 1, 2], [blue, 4, 3]], [[red, top, 2], [blue, bottom, 4]], "1R 1U 2D",
    [[blue, 4, 3], [red, 1, 2]]],
  ["Зрізані кути", 50, [" ....", ".....", ".....", ".....", ".... "],
    [[red, 1, 2], [blue, 4, 1], [green, 1, 0]],
    [[red, top, 1], [blue, bottom, 4], [green, right, 0]], "3R 1U 2D"],
  ["Вузький чи широкий", 93, [".....", ".....", ".....", ".....", "....."],
    [[red, 0, 1, 2], [red, 1, 3], [blue, 2, 4]],
    [[red, top, 0], [red, top, 3, 2], [blue, right, 0]], "1R 1U 2L 2U 3U 3R"],
  ["Під дзвіночком", 50, [".....", ".....", "..#..", ".....", "....."],
    [[red, 0, 1, 1, 2], [blue, 4, 2], [green, 1, 4]],
    [[red, bottom, 1], [blue, top, 4], [green, left, 4]], "1R 3L 1D 2U"],
  ["Край майстерні", 80, ["  ....", " .....", "......", "..... ", "....  "],
    [[red, 2, 2, 2], [blue, 3, 0], [green, 5, 1], [gold, 4, 2], [purple, 1, 2]],
    [[red, top, 2, 2], [blue, left, 0], [green, top, 5], [gold, bottom, 4], [purple, left, 2]],
    "2L 1U 3U 4D 5L"],
  ["Між двома отворами", 75, ["......", "..#...", "......", "..#...", "......"],
    [[red, 1, 2], [blue, 4, 2], [green, 4, 4], [gold, 0, 0]],
    [[red, right, 2], [blue, bottom, 4], [green, left, 4], [gold, bottom, 0]], "3L 2D 1R 4D"],
  ["Запас зі складу", 75, ["##....", "##....", "...#..", ".###..", ".###.."],
    [[red, 1, 2], [blue, 4, 2, 1, 2], [green, 4, 0, 2], [gold, 0, 3]],
    [[red, top, 2], [blue, right, 2, 2], [green, bottom, 4, 2], [gold, left, 3]], "1R 1U 2R 3D 4L",
    [[blue, 4, 2, 1, 2], [red, 2, 0]]],
  ["Довга зміна", 93, [" ... ", ".....", ".....", ".....", " ... "],
    [[red, 0, 2], [blue, 1, 2], [green, 2, 0], [gold, 0, 1]],
    [[red, right, 2], [blue, top, 4], [green, right, 0], [gold, right, 3]], "2R 2U 1R 4D 4R 3R"],

  // 21–27: disconnected islands, L and plus boards, and axis locks.
  ["Два острівці", 70, ["... ...", "... ...", "... ...", "... ..."],
    [[red, 1, 1], [blue, 0, 2], [green, 5, 2], [gold, 6, 1]],
    [[red, left, 1], [blue, top, 0], [green, right, 2], [gold, bottom, 6]], "1L 2U 3R 4D"],
  ["Стіл літерою Г", 75, ["..   ", "..   ", "..   ", ".....", "....."],
    [[red, 0, 1], [blue, 3, 4, 2], [green, 1, 3]],
    [[red, bottom, 1], [blue, right, 4], [green, right, 3]], "1R 3R 1D 2R"],
  ["Перехрестя", 90, ["  .  ", "  .  ", ".....", "  .  ", "  .  "],
    [[red, 3, 2], [blue, 2, 2], [green, 2, 3], [green, 1, 2]],
    [[red, left, 2], [blue, top, 2], [green, bottom, 2]], "2U 3D 4R 4D 1L"],
  ["Тільки по рейках", 60, [".....", ".....", ".....", ".....", "....."],
    [[red, 1, 2, 1, 1, horizontal], [blue, 3, 2, 1, 1, vertical],
      [green, 3, 4, 1, 1, horizontal], [gold, 4, 0, 1, 1, vertical]],
    [[red, right, 2], [blue, bottom, 3], [green, left, 4], [gold, bottom, 4]], "3L 2D 1R 4D"],
  ["Верхній і нижній цехи", 75, ["..... ", "..... ", "      ", " .....", " ....."],
    [[red, 1, 1], [blue, 1, 0], [green, 2, 3, 2], [gold, 4, 4], [purple, 1, 4]],
    [[red, top, 1], [blue, left, 0], [green, bottom, 2, 2], [gold, right, 4], [purple, left, 4]],
    "2L 1U 3D 4R 5L"],
  ["Підміна в майстерні", 85, ["...   ", "...   ", "..... ", "..#...", "......"],
    [[red, 0, 2, 2, 1, horizontal], [blue, 2, 0], [green, 2, 1, 1, 2, vertical],
      [gold, 4, 3], [purple, 4, 4]],
    [[red, right, 2], [blue, left, 0], [green, top, 2], [gold, right, 3], [purple, top, 4]],
    "2L 3U 1R 4R 5U", [[green, 2, 1, 1, 2, vertical], [red, 0, 2, 2, 1, horizontal]]],
  ["Широке перехрестя", 90, ["  ..  ", "  ..  ", "......", "......", "  ..  ", "  ..  "],
    [[red, 0, 2, 2, 2], [blue, 2, 2, 1, 2, vertical], [green, 2, 5],
      [gold, 3, 5], [purple, 2, 0]],
    [[red, right, 2, 2], [blue, bottom, 2], [green, right, 5], [gold, bottom, 3], [purple, top, 2]],
    "4D 3R 2D 1R 5U"],

  // 28–30: combine routing, unusual terrain and locks before the sleigh leaves.
  ["Вечірні збори", 105, [" .... ", "......", "..#...", "......", " .... "],
    [[red, 0, 3, 2, 1, horizontal], [blue, 5, 2, 1, 2, vertical],
      [green, 4, 0, 1, 1, horizontal], [gold, 1, 1, 2], [purple, 5, 1]],
    [[red, right, 3], [blue, top, 5], [green, left, 0], [gold, bottom, 3, 2], [purple, right, 1]],
    "4R 5R 3L 2U 1R 4D"],
  ["Останній перепочинок", 85, ["..  ...", "... ...", "... ...", "...  .."],
    [[red, 0, 1, 2], [blue, 1, 0, 1, 1, horizontal], [green, 4, 1, 1, 1, horizontal],
      [gold, 5, 1, 1, 1, vertical], [purple, 5, 3, 1, 1, horizontal]],
    [[red, top, 0, 2], [blue, left, 0], [green, right, 1], [gold, bottom, 5], [purple, right, 3]],
    "2L 1U 5R 4D 3R"],
  ["Сани вирушають", 110, ["  .... ", " ......", ".......", "...#...", ".......", " ......", "  .... "],
    [[red, 2, 4, 2, 1, horizontal], [blue, 5, 4, 1, 2, vertical],
      [green, 5, 0, 1, 1, horizontal], [gold, 1, 1, 2],
      [purple, 0, 4, 1, 1, vertical], [purple, 0, 2, 1, 1, horizontal]],
    [[red, left, 4], [blue, top, 5], [green, left, 0], [gold, bottom, 3, 2],
      [purple, top, 0], [purple, right, 2]], "6R 5U 1L 4D 4R 4D 3L 2U",
    [[blue, 5, 4, 1, 2, vertical], [red, 1, 4, 2, 1, horizontal]]],
];

const directions = { L: [-1, 0], R: [1, 0], U: [0, -1], D: [0, 1] };

function makeGift([color, x, y, w = 1, h = 1, axis], id) {
  return { id, color, x, y, w, h, ...(axis === undefined ? {} : { axis }) };
}

for (const [index, [name, timeLimit, grid, placements, belts, moves, queue]] of levels.entries()) {
  const id = index + 1;
  const gifts = placements.map((placement, i) => makeGift(placement, i + 1));
  const exits = belts.map(([color, side, offset, width = 1], i) => ({ id: i + 1, color, side, offset, width }));
  const solution = moves.split(" ").map((move) => {
    const [dx, dy] = directions[move.at(-1)];
    return { giftId: Number(move.slice(0, -1)), dx, dy };
  });
  const level = { id, name, grid, gifts, exits, timeLimit, solution };

  if (queue) {
    level.spawns = queue.map((placement, i) => ({ gift: makeGift(placement, gifts.length + i + 1) }));
    const totals = [0, 0, 0, 0, 0];
    for (const { color } of gifts) totals[color]++;
    for (const { gift: { color } } of level.spawns) totals[color]++;
    level.goals = totals.flatMap((count, color) => count ? [{ color, count }] : []);
  }

  const filename = `level-${String(id).padStart(2, "0")}.json`;
  writeFileSync(new URL(`../../levels/${filename}`, import.meta.url), JSON.stringify(level, null, 2) + "\n");
}
