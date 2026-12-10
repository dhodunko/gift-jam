import { describe, expect, it } from "vitest";
import { starsForClear, starsForTime } from "./stars";

describe("win stars", () => {
  it.each([[0.20, 3], [0.200001, 2], [0.50, 2], [0.500001, 1], [1.0, 1]])(
    "rates fraction %s as %s stars", (fraction, stars) => {
      expect(starsForTime(fraction)).toBe(stars);
    },
  );

  it("uses the original time limit when the clock includes granted time", () => {
    expect(starsForClear(60, 48)).toBe(3);
    expect(starsForClear(60, 30)).toBe(2);
    expect(starsForClear(60, 70)).toBe(3);
  });

  it("awards three stars on the untimed tutorial", () => {
    expect(starsForClear(0, 0)).toBe(3);
  });
});
