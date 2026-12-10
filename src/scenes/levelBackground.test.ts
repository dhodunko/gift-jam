import { describe, expect, it } from "vitest";
import { backgroundForLevel } from "./levelBackground";

describe("backgroundForLevel", () => {
  const levels = Array.from({ length: 60 }, (_, index) => index + 1);

  it("starts with the warm, snow and night level pairs", () => {
    expect(levels.slice(0, 6).map(backgroundForLevel)).toEqual(["warm", "warm", "snow", "snow", "night", "night"]);
  });

  it("chooses the same background when levels are visited in a different order", () => {
    const inOrder = levels.map(backgroundForLevel);
    for (const level of [...levels].reverse()) {
      expect(backgroundForLevel(level)).toBe(inOrder[level - 1]);
    }
  });

  it("shares backgrounds within pairs and changes them between adjacent pairs", () => {
    for (let level = 1; level <= levels.length; level += 2) {
      expect(backgroundForLevel(level)).toBe(backgroundForLevel(level + 1));
      expect(backgroundForLevel(level)).not.toBe(backgroundForLevel(level + 2));
    }
  });

  it("uses all three variants in each shuffled group of pairs", () => {
    for (let level = 1; level <= levels.length; level += 6) {
      expect(new Set([level, level + 2, level + 4].map(backgroundForLevel)))
        .toEqual(new Set(["warm", "night", "snow"]));
    }
  });
});
