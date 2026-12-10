import { describe, expect, it } from "vitest";
import { Axis, GameStatus, GiftColor, Side } from "../shared/types";
import type { Move } from "../shared/types";
import { Board, createGame, solve } from "../core";
import { getLevel } from "./index";
import { validateLevel } from "./validate";

const ids = Array.from({ length: 30 }, (_, index) => index + 1);
const campaignLevels = ids.map((id) => getLevel(id));

describe("campaign content", () => {
  it("has 30 distinct title keys and boards", () => {
    expect(campaignLevels.map(({ id }) => id)).toEqual(ids);
    expect(new Set(campaignLevels.map(({ name }) => name)).size).toBe(ids.length);
    const layouts = new Set<string>();
    for (const { id, grid, gifts, exits, name } of campaignLevels) {
      expect(name).toBe(`level.name.${id}`);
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

  it.each(ids)("validates board %i", (id) => {
    expect(validateLevel(getLevel(id))).toEqual([]);
  });

  it.each([-1, 0.5, 5])("rejects invalid gift and exit colour %s", (color) => {
    const level = getLevel(1);
    level.gifts[0].color = color as GiftColor;
    level.exits[0].color = color as GiftColor;
    expect(validateLevel(level)).toEqual(expect.arrayContaining([
      "Gift 1 has an invalid colour",
      "Exit 1 has an invalid colour",
    ]));
  });

  it("keeps legacy twist fields out of all campaign JSON files", () => {
    const files = import.meta.glob("../../levels/level-*.json", { eager: true, import: "default" });
    expect(Object.keys(files)).toHaveLength(ids.length);
    for (const [filename, level] of Object.entries(files)) {
      for (const field of ["twist", "goals", "spawns"]) {
        expect(level, filename).not.toHaveProperty(field);
      }
    }
  });

  it("requires at least two rows and columns and excludes 2×2 campaign boards", () => {
    for (const { id, grid } of campaignLevels) {
      const rows = grid.length;
      const cols = grid[0]?.length ?? 0;
      expect(rows >= 2 && cols >= 2 && !(rows === 2 && cols === 2), `level ${id}: ${cols}×${rows}`).toBe(true);
    }
  });

  it("keeps lighter fill on levels 1 and 3 and 70–85% on the other boards", () => {
    for (const { id, grid, gifts } of campaignLevels) {
      const playable = grid.join("").split(".").length - 1;
      const occupied = gifts.reduce((count, gift) => count + (gift.cells?.length ?? gift.w * gift.h), 0);
      const fill = occupied / playable;
      if (id === 1) {
        expect(fill, "tutorial fill").toBeCloseTo(1 / 3);
      } else {
        const [min, max] = id === 3 ? [0.55, 0.70] : [0.70, 0.85];
        expect(fill, `level ${id}`).toBeGreaterThanOrEqual(min);
        expect(fill, `level ${id}`).toBeLessThanOrEqual(max);
      }
    }
  });

  it.each([1, 2])("teaches straight deliveries on level %i", (id) => {
    const level = getLevel(id);
    const game = createGame(level);
    const directions = {
      [Side.Top]: { dx: 0, dy: -1 },
      [Side.Right]: { dx: 1, dy: 0 },
      [Side.Bottom]: { dx: 0, dy: 1 },
      [Side.Left]: { dx: -1, dy: 0 },
    };
    for (const { giftId } of level.solution!) {
      const gift = level.gifts.find(gift => gift.id === giftId)!;
      const exit = level.exits.find(exit => exit.color === gift.color)!;
      expect(game.apply({ giftId, ...directions[exit.side] }).exitId).toBe(exit.id);
    }
    expect(game.state().status).toBe(GameStatus.Won);
  });

  it("gives the tutorial's rightmost gift a clear drag to the star conveyor", () => {
    const tutorial = getLevel(1);
    expect(tutorial.grid).toEqual(["...", "...", "..."]);
    const [exit] = tutorial.exits;
    const firstGift = tutorial.gifts.reduce((rightmost, gift) => gift.x > rightmost.x ? gift : rightmost);
    expect(exit).toMatchObject({ side: Side.Right, color: GiftColor.Red, offset: firstGift.y });
    expect(tutorial.solution?.[0].giftId).toBe(firstGift.id);
    const secondGift = tutorial.gifts.find(gift => gift.id !== firstGift.id)!;
    expect(createGame(tutorial).apply({ giftId: secondGift.id, deliver: true }).blocked).toBe(true);
  });

  it("teaches a turn on level 3 after clearing the front gift", () => {
    const level = getLevel(3);
    expect(level.grid).toEqual(["...", "...", "..."]);
    expect(level.gifts).toHaveLength(3);
    expect(new Set(level.gifts.map(gift => gift.color)).size).toBe(2);
    const [front, rear] = level.gifts;
    const [goldExit] = level.exits;
    const game = createGame(level);
    expect(game.apply({ giftId: rear.id, deliver: true }).blocked).toBe(true);
    expect(game.apply({ giftId: front.id, dx: 0, dy: 1 }).exitId).toBe(goldExit.id);
    const delivery = game.apply({ giftId: rear.id, deliver: true });
    expect(delivery.exitId).toBe(goldExit.id);
    expect(delivery.to.x).not.toBe(delivery.from.x);
  });

  it("introduces mechanics in order and includes a late relief puzzle", () => {
    const tutorial = getLevel(1);
    expect(tutorial.timeLimit).toBe(0);
    expect(tutorial.gifts).toHaveLength(2);
    expect(tutorial.exits).toHaveLength(1);
    expect(tutorial.solution).toHaveLength(2);

    expect(campaignLevels.slice(0, 5).every(({ gifts }) => gifts.every(({ cells }) => !cells))).toBe(true);
    expect(getLevel(6).gifts.some(({ cells }) => cells?.length === 3)).toBe(true);
    const elbows = campaignLevels.slice(5, 12).flatMap(({ gifts }) =>
      gifts.filter(({ cells }) => cells?.length === 3).map(({ cells }) => cells!));
    const spineAndBranch = elbows.map(cells => cells.map(({ x, y }) => `${x},${y}`));
    expect(new Set(spineAndBranch.map(cells => cells.join("_"))).size).toBe(8);
    expect(new Set(spineAndBranch.map(cells => [...cells].sort().join("_"))).size).toBe(4);
    expect(campaignLevels.slice(0, 12).every(({ gifts }) => gifts.every(({ cells }) => cells?.length !== 5))).toBe(true);
    expect(getLevel(13).gifts.some(({ cells }) => cells?.length === 5)).toBe(true);
    expect(campaignLevels.slice(0, 12).every(({ grid }) => grid.every((row) => /^\.+$/.test(row)))).toBe(true);
    expect(campaignLevels.slice(12, 20).some(({ grid }) => grid.some((row) => /\.#\./.test(row)))).toBe(true);
    expect(campaignLevels.slice(12, 20).some(({ grid, exits }) =>
      grid.some((row) => row.includes(" ")) && exits.some(({ width }) => width === 1))).toBe(true);
    expect(getLevel(21).grid.every(row => /^\.+ \.+$/.test(row))).toBe(true);
    expect(getLevel(22).grid).toEqual(["..  ", "..  ", "..  ", "....", "...."]);
    expect(getLevel(22).gifts.some(({ cells }) => cells?.length === 3)).toBe(true);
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

  it("can slide a plus over holes in its empty corners but cannot exit through two lanes", () => {
    const plus = getLevel(13).gifts.find(({ cells }) => cells?.length === 5)!;
    const level = getLevel(13);
    level.grid = ["#....", ".....", "....#"];
    level.gifts = [plus];
    level.exits = [{ id: 1, side: Side.Top, color: plus.color, offset: 1, width: 2 }];

    const narrow = new Board(level);
    expect(narrow.reachable(narrow.initial, plus.id)).toEqual([
      { x: 0, y: 0, exits: [] }, { x: 1, y: 0, exits: [] }, { x: 2, y: 0, exits: [] },
    ]);
    expect(createGame(level).apply({ giftId: plus.id, deliver: true }).blocked).toBe(true);

    level.exits[0].width = 3;
    expect(validateLevel(level)).toEqual([]);
    const game = createGame(level);
    expect(game.apply({ giftId: plus.id, to: { x: 1, y: 0 }, dx: 0, dy: -1, deliver: true }).exitId).toBe(1);
    expect(game.state().status).toBe(GameStatus.Won);
  });

  it("rejects a staggered face, a face behind a wall and a blocked gift footprint", () => {
    const level = getLevel(1);
    level.grid = [" ..#", "...."];
    level.gifts = level.gifts.map((gift, x) => ({ ...gift, x, y: 1, w: 1, h: 1 }));
    level.exits = [
      { id: 1, color: 0, side: Side.Top, offset: 0, width: 2 },
      { id: 2, color: 0, side: Side.Top, offset: 3, width: 1 },
    ];
    level.gifts.push({ ...level.gifts[0], id: 99, x: 3, y: 0 });
    const errors = validateLevel(level);
    expect(errors.filter(error => error.includes("contiguous exposed face"))).toHaveLength(2);
    expect(errors).toContain("Gift 99 overlaps terrain at (3, 0)");
  });

  it("requires a compatible exit for every gift even with legacy goals", () => {
    const level = getLevel(1);
    level.gifts[1].axis = Axis.Vertical;
    level.goals = [{ color: level.gifts[0].color, count: 1 }];
    expect(validateLevel(level)).toContain(`Gift ${level.gifts[1].id} has no compatible exit`);
  });

  it("returns detached copies of every nested value", () => {
    const base = getLevel(13);
    base.grid[0] = "#####";
    base.gifts[0].x = -1;
    base.exits[0].offset = -1;
    base.solution![0].giftId = -1;
    base.solution!.find(move => move.to)!.to!.x = -1;
    expect(getLevel(13)).toEqual(campaignLevels[12]);

    const shaped = getLevel(22);
    shaped.gifts.find(gift => gift.cells)!.cells![0].x = -1;
    expect(getLevel(22)).toEqual(campaignLevels[21]);
  });

  it.each([-1, 0, 1.5, 30.5, 31, NaN, Infinity])("rejects out-of-range id %s", (id) => {
    expect(() => getLevel(id)).toThrow(RangeError);
  });
});

describe("campaign solver and replay", () => {
  it("keeps the difficulty bands and local peaks", () => {
    const moves = campaignLevels.map(level => level.solution!.length);
    const bands = [[1, 3, 2, 3], [4, 5, 4, 6], [6, 12, 5, 8], [13, 20, 7, 10], [21, 30, 9, 13]];
    for (const [first, last, min, max] of bands) {
      for (const count of moves.slice(first - 1, last)) {
        expect(count).toBeGreaterThanOrEqual(min);
        expect(count).toBeLessThanOrEqual(max);
      }
    }
    for (const peak of [10, 15, 20, 25, 30]) {
      expect(moves[peak - 1]).toBeGreaterThan(moves[peak - 2]);
      if (peak < 30) expect(moves[peak - 1]).toBeGreaterThan(moves[peak]);
    }
  });

  it("keeps the campaign timer targets and gives the finale the tightest timed route", () => {
    expect(campaignLevels.map(level => level.timeLimit)).toEqual([
      0, 26, 26, 30, 36, 29, 29, 34, 38, 42,
      34, 38, 42, 42, 52, 42, 38, 38, 38, 52,
      47, 47, 47, 47, 65, 45, 44, 51, 41, 50,
    ]);

    const finale = campaignLevels[29];
    const finaleSecondsPerMove = finale.timeLimit / finale.solution!.length;
    for (const level of campaignLevels.slice(1, 29)) {
      expect(level.timeLimit / level.solution!.length, `level ${level.id}`).toBeGreaterThan(finaleSecondsPerMove);
    }
  });

  it.each(ids)("level %i reaches Won in the stored optimal move count", (id) => {
    const label = `level ${id}`;
    const level = getLevel(id);
    const path = solve(level, 100000);
    if (path === null) throw new Error(`${label}: no path within 100000 nodes`);
    const stored = level.solution;
    if (!stored) throw new Error(`${label}: missing stored solution`);

    expect(createGame(level).state().timeLeft).toBe(level.timeLimit);
    if (id > 1) {
      expect(level.timeLimit).toBeGreaterThanOrEqual(Math.max(12, Math.ceil(1.3 * path.length + 4)));
    }

    function replay(moves: Move[], source: string): void {
      const game = createGame(level);
      for (const [index, move] of moves.entries()) {
        if (id > 1) game.tick(1.3);
        expect(move, `${label}: ${source} move form`).not.toHaveProperty("steps");
        expect(Boolean(move.to) || move.deliver === true, `${label}: ${source} move form`).toBe(true);
        expect(game.apply(move).blocked, `${label}: ${source} move ${index + 1}`).toBe(false);
      }
      expect(game.state().status, `${label}: ${source} after ${moves.length} moves`).toBe(GameStatus.Won);
      expect(game.state().moves).toBe(moves.length);
    }

    replay(path, "solver");
    replay(stored, "stored solution");
    expect(stored).toHaveLength(path.length);
    if (id >= 6) expect(path.some(move => move.to && !move.deliver)).toBe(true);
  });
});
