import { describe, expect, it } from "vitest";
import { Axis } from "../shared/types";
import { axisArrowAnchors } from "./axisArrowAnchors";

describe("axis arrow anchors", () => {
  it.each([undefined, Axis.Any])("omits arrows for axis %s", axis => {
    expect(axisArrowAnchors({ axis, w: 1, h: 1 }, 56)).toEqual([]);
  });

  it.each([
    [Axis.Horizontal, 1, 1, [[2.75, 28, Math.PI], [53.25, 28, 0]]],
    [Axis.Horizontal, 2, 3, [[2.75, 84, Math.PI], [109.25, 84, 0]]],
    [Axis.Vertical, 1, 1, [[28, 2.75, -Math.PI / 2], [28, 53.25, Math.PI / 2]]],
    [Axis.Vertical, 2, 3, [[56, 2.75, -Math.PI / 2], [56, 165.25, Math.PI / 2]]],
  ] as const)("centers axis %i arrows on a %i × %i footprint", (axis, w, h, expected) => {
    expect(axisArrowAnchors({ axis, w, h }, 56).map(({ x, y, angle }) => [x, y, angle])).toEqual(expected);
  });

  it("keeps a plus-shaped gift's arrows centered and scales them with the cell", () => {
    const cells = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }];
    const gift = { axis: Axis.Horizontal, w: 3, h: 3, cells };
    expect(axisArrowAnchors(gift, 28)).toEqual(axisArrowAnchors(gift, 56).map(({ x, y, angle }) => ({
      x: x / 2, y: y / 2, angle,
    })));
    expect(axisArrowAnchors(gift, 56).map(({ y }) => y)).toEqual([84, 84]);
  });

  it("shifts a midpoint only where an arrow would cross into a missing cell", () => {
    const cells = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }];
    const footprint = { w: 2, h: 2, cells };
    expect(axisArrowAnchors({ ...footprint, axis: Axis.Horizontal }, 56).map(({ y }) => y)).toEqual([65, 56]);
    expect(axisArrowAnchors({ ...footprint, axis: Axis.Vertical }, 56).map(({ x }) => x)).toEqual([65, 56]);
  });
});
