import { describe, expect, it } from "vitest";
import { nextComicPanel } from "./comic";

describe("comic progression", () => {
  it("advances through four panels and then finishes", () => {
    expect([1, 2, 3, 4].map(panel => nextComicPanel(panel))).toEqual([2, 3, 4, null]);
  });

  it("skips directly to the menu from any panel", () => {
    expect([1, 2, 3, 4].map(panel => nextComicPanel(panel, true))).toEqual([null, null, null, null]);
  });
});
