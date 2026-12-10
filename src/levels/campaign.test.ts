import { describe, expect, it } from "vitest";
import { Axis, COLOR_SYMBOL, GameStatus, Side } from "../shared/types";
import type { Game, LevelData, Move } from "../shared/types";
import { getLevel } from "./index";
import { validateLevel } from "./validate";

interface CoreApi {
  createGame(level: LevelData): Game;
  solve(level: LevelData, maxNodes: number): Move[] | null;
}

const coreModules = import.meta.glob<CoreApi>("../core/index.ts");
const loadCore = coreModules["../core/index.ts"];
const coreReady = Object.hasOwn(coreModules, "../core/index.ts");
const ids = Array.from({ length: 30 }, (_, index) => index + 1);
const baseLevels = ids.map((id) => getLevel(id));
const twistIds = ids.filter((id) => getLevel(id, true).spawns !== undefined);

describe("campaign content", () => {
  it("has the canonical colour symbols and 30 distinct Ukrainian titles and boards", () => {
    expect(COLOR_SYMBOL).toEqual(["star", "snowflake", "bell", "tree", "heart"]);
    expect(baseLevels.map(({ id }) => id)).toEqual(ids);
    expect(new Set(baseLevels.map(({ name }) => name)).size).toBe(ids.length);
    const layouts = new Set<string>();
    for (const { grid, gifts, exits, name } of baseLevels) {
      expect(name).toMatch(/^[А-Яа-яІіЇїЄєҐґ\s’'-]+$/u);
      // Ignore colours, IDs and array order when checking distinct layouts.
      const key = JSON.stringify([
        grid,
        gifts.map(({ x, y, w, h, axis }) => [x, y, w, h, axis ?? Axis.Any].join(",")).sort(),
        exits.map(({ side, offset, width }) => [side, offset, width].join(",")).sort(),
      ]);
      expect(layouts.has(key), name).toBe(false);
      layouts.add(key);
    }
  });

  it.each(ids)("validates board %i in both flag modes", (id) => {
    for (const twist of [false, true]) {
      expect(validateLevel(getLevel(id, twist)), `level ${id}, twist=${twist}`).toEqual([]);
    }
  });

  it("introduces mechanics in order and includes a late relief puzzle", () => {
    const tutorial = getLevel(1);
    expect(tutorial.timeLimit).toBe(0);
    expect(tutorial.gifts).toHaveLength(1);
    expect(tutorial.exits).toHaveLength(1);
    expect(tutorial.solution).toHaveLength(1);

    expect(baseLevels.slice(0, 5).every(({ gifts }) => gifts.every(({ w, h }) => w === 1 && h === 1))).toBe(true);
    expect(baseLevels.slice(5, 12).some(({ gifts, exits }) =>
      gifts.some(({ w, h }) => w > 1 && h > 1) && exits.some(({ width }) => width === 2))).toBe(true);
    expect(baseLevels.slice(0, 12).every(({ grid }) => grid.every((row) => /^\.+$/.test(row)))).toBe(true);
    expect(baseLevels.slice(12, 20).some(({ grid }) => grid.some((row) => /\.#\./.test(row)))).toBe(true);
    expect(baseLevels.slice(12, 20).some(({ grid, exits }) =>
      grid.some((row) => row.includes(" ")) && exits.some(({ width }) => width === 1))).toBe(true);
    expect(getLevel(21).grid).toEqual(["... ...", "... ...", "... ...", "... ..."]);
    expect(getLevel(22).grid).toEqual(["..   ", "..   ", "..   ", ".....", "....."]);
    expect(getLevel(23).grid).toEqual(["  .  ", "  .  ", ".....", "  .  ", "  .  "]);
    expect(getLevel(24).gifts.map(({ axis }) => axis)).toContain(Axis.Horizontal);
    expect(getLevel(24).gifts.map(({ axis }) => axis)).toContain(Axis.Vertical);
    const finale = getLevel(30);
    expect(finale.grid.join("")).toContain("#");
    expect(finale.grid.join("")).toContain(" ");
    expect(finale.gifts.some(({ w }) => w > 1)).toBe(true);
    expect(finale.gifts.some(({ axis }) => axis === Axis.Vertical)).toBe(true);
    expect(getLevel(29).solution!.length).toBeLessThan(getLevel(28).solution!.length);
    expect(getLevel(29).solution!.length).toBeLessThan(finale.solution!.length);
  });

  it("rejects a staggered face, a face behind a wall and a blocked spawn footprint", () => {
    const staggered = getLevel(14);
    staggered.exits[0] = { id: 1, color: 0, side: Side.Top, offset: 0, width: 2 };
    expect(validateLevel(staggered)).toContain("Exit 1 must have one contiguous exposed face");

    const twist = getLevel(13, true);
    twist.grid[0] = "..#..";
    twist.spawns![1].gift.x = 3;
    expect(validateLevel(twist)).toEqual(expect.arrayContaining([
      "Exit 1 must have one contiguous exposed face",
      "Gift 4 overlaps terrain at (3, 2)",
    ]));
  });

  it("allows surplus gifts when enough gifts can satisfy the explicit goal", () => {
    const level = getLevel(2);
    level.gifts[1].color = level.gifts[0].color;
    level.gifts[1].axis = Axis.Vertical;
    level.goals = [{ color: level.gifts[0].color, count: 1 }];
    expect(validateLevel(level)).toEqual([]);
    level.goals[0].count = 2;
    expect(validateLevel(level)).toContain("Invalid or duplicate goal for colour 0");
  });

  it("enables ordered goals and spawns only on selected levels after the terrain introduction", () => {
    expect(twistIds).toEqual([13, 19, 26, 30]);
    for (const id of ids) {
      const base = getLevel(id);
      const alternate = getLevel(id, true);
      expect(getLevel(id, false)).toEqual(base);
      expect(base).not.toHaveProperty("goals");
      expect(base).not.toHaveProperty("spawns");
      expect(base.solution?.length).toBeGreaterThan(0);
      if (twistIds.includes(id)) {
        expect(alternate.goals?.length).toBeGreaterThan(0);
        expect(alternate.spawns).toHaveLength(2);
        expect(alternate).not.toHaveProperty("solution");
        expect(alternate.gifts).toEqual(base.gifts);
        expect(alternate.exits).toEqual(base.exits);
        expect(alternate.grid).toEqual(base.grid);
        expect(alternate.name).toBe(base.name);
        expect(alternate.timeLimit).toBe(base.timeLimit);
        expect(alternate.id).toBe(base.id);
      } else {
        expect(alternate).toEqual(base);
      }
    }
  });

  it("returns detached copies of every nested value", () => {
    const base = getLevel(13);
    base.grid[0] = "#####";
    base.gifts[0].x = -1;
    base.exits[0].offset = -1;
    base.solution![0].giftId = -1;
    expect(getLevel(13)).toEqual(baseLevels[12]);

    const twist = getLevel(13, true);
    const original = getLevel(13, true);
    twist.goals![0].count = 99;
    twist.spawns![0].gift.x = -1;
    twist.spawns!.reverse();
    expect(getLevel(13, true)).toEqual(original);
  });

  it.each([-1, 0, 1.5, 30.5, 31, NaN, Infinity])("rejects out-of-range id %s", (id) => {
    expect(() => getLevel(id)).toThrow(RangeError);
  });
});

const cases = [
  ...ids.map((id) => ({ id, twist: false, mode: "base" })),
  ...twistIds.map((id) => ({ id, twist: true, mode: "twist" })),
];

describe("campaign solver and replay", () => {
  for (const { id, twist, mode } of cases) {
    it.skipIf(!coreReady)(`level ${id} (${mode}) reaches Won`, async () => {
      const { solve, createGame } = await loadCore();
      const label = `level ${id} (${mode})`;
      const path = solve(getLevel(id, twist), 100000);
      if (path === null) throw new Error(`${label}: no path within 100000 nodes`);

      function replay(moves: Move[], source: string): void {
        const game = createGame(getLevel(id, twist));
        for (const [index, move] of moves.entries()) {
          expect(game.apply(move).blocked, `${label}: ${source} move ${index + 1}`).toBe(false);
        }
        expect(game.state().status, `${label}: ${source} after ${moves.length} moves`).toBe(GameStatus.Won);
      }

      replay(path, "solver");
      const authored = getLevel(id, twist).solution;
      if (authored) replay(authored, "authored solution");
      console.info(`${label}: solver ${path.length} moves${authored ? `, authored ${authored.length} moves` : ""}`);
    });
  }
});
