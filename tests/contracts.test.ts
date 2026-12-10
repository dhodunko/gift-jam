import { describe, expect, it } from "vitest";
import example from "../levels/example.json";
import type { LevelData } from "../src/shared/types";

describe("level contract", () => {
  it("example level parses and every gift fits the grid", () => {
    const level = example as LevelData;
    const rows = level.grid.length;
    const cols = level.grid[0].length;
    for (const g of level.gifts) {
      expect(g.x + g.w).toBeLessThanOrEqual(cols);
      expect(g.y + g.h).toBeLessThanOrEqual(rows);
      for (let y = g.y; y < g.y + g.h; y++)
        for (let x = g.x; x < g.x + g.w; x++) expect(level.grid[y][x]).toBe(".");
    }
    for (const e of level.exits) expect(level.gifts.some((g) => g.color === e.color)).toBe(true);
  });
});
