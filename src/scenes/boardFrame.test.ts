import { describe, expect, it } from "vitest";
import { GiftColor, Side, type ExitDef } from "../shared/types";
import { frameGaps, frameSegments } from "./boardFrame";

function exit(side: Side, offset: number, width: number, id = 1): ExitDef {
  return { id, color: GiftColor.Red, side, offset, width };
}

describe("board frame gaps", () => {
  const grid = [".....", ".....", ".....", "....."];

  it.each([
    [Side.Top, 0, 0],
    [Side.Right, 4, 5],
    [Side.Bottom, 3, 4],
    [Side.Left, 0, 0],
  ])("cuts exactly the requested width on side %s at its board edge", (side, face, edge) => {
    for (const width of [1, 2, 3]) {
      const opening = exit(side, 1, width);
      expect(frameGaps(grid, [opening])).toEqual([{ exit: opening, edge, face, start: 1, end: 1 + width }]);
    }
  });

  it("preserves solid space between exits and keeps adjacent intervals exact", () => {
    const exits = [exit(Side.Top, 0, 1), exit(Side.Top, 2, 1, 2), exit(Side.Top, 3, 2, 3)];
    expect(frameGaps(grid, exits).map(({ start, end }) => [start, end])).toEqual([[0, 1], [2, 3], [3, 5]]);
  });

  it("uses the recessed edge for perpendicular exits sharing a cut corner", () => {
    const exits = [exit(Side.Top, 0, 1), exit(Side.Left, 0, 1, 2)];
    expect(frameGaps([" ..", "...", "..."], exits)).toEqual(exits.map(opening => ({
      exit: opening, face: 1, edge: 1, start: 0, end: 1,
    })));
  });

  it("skips uneven, blocked and out-of-bounds openings", () => {
    const exits = [exit(Side.Top, 0, 2), exit(Side.Top, 2, 1, 2), exit(Side.Right, 2, 1, 3)];
    expect(frameGaps([" .#", "..."], exits)).toEqual([]);
  });
});

describe("board frame segments", () => {
  it("restores each segment once its exits retire and opens them again on a fresh board", () => {
    const grid = [" ...", "....", "...."];
    const exits = [exit(Side.Top, 0, 1), exit(Side.Left, 0, 1, 2), exit(Side.Bottom, 1, 2, 3)];
    const segments = frameSegments(frameGaps(grid, exits), 64);
    const restored = (removed: number[]) => segments.filter(({ exitIds }) => exitIds.every(id => removed.includes(id)));

    expect(restored([1])).toEqual([{ x: 0, y: 40, width: 40, height: 24, exitIds: [1] }]);
    expect(restored([1, 2])).toEqual([
      { x: 40, y: 0, width: 24, height: 40, exitIds: [2] },
      { x: 0, y: 40, width: 40, height: 24, exitIds: [1] },
      { x: 40, y: 40, width: 24, height: 24, exitIds: [1, 2] },
    ]);
    expect(restored([1, 2, 3])).toEqual(segments);
    expect(segments[3]).toEqual({ x: 64, y: 192, width: 128, height: 24, exitIds: [3] });
    expect(restored([])).toEqual([]);
  });
});
