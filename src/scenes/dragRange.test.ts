import { describe, expect, it } from "vitest";
import { Board } from "../core";
import { Axis, GiftColor, Side, type GiftDef, type LevelData } from "../shared/types";
import { DragPath } from "./dragRange";

const parcel: GiftDef = { id: 1, color: GiftColor.Red, x: 0, y: 0, w: 1, h: 1 };
const belt = { id: 1, color: parcel.color, side: Side.Right, offset: 0, width: 1 };

function setup(grid: string[], gift: GiftDef = parcel, exits: LevelData["exits"] = [belt], others: GiftDef[] = []) {
  const board = new Board({ id: 1, name: "Drag path", grid, gifts: [gift, ...others], exits, timeLimit: 0 });
  return new DragPath(board.reachable(board.initial, gift.id));
}

describe("drag path", () => {
  it("steps around an obstacle and turns without diagonal shortcuts", () => {
    const drag = setup([".#.", "..."]);
    drag.aim(2, 0, 0);
    const cells = [];
    for (let index = 0; index !== drag.target;) {
      index = drag.next(index);
      const { x, y } = drag.placements[index];
      cells.push([x, y]);
    }
    expect(cells).toEqual([[0, 1], [1, 1], [2, 1], [2, 0]]);
  });

  it("reroutes from the end of the current segment when the pointer turns back", () => {
    const drag = setup([".#.", "..."]);
    drag.aim(2, 0, 0);
    const segmentEnd = drag.next(0);
    drag.aim(0, 0, segmentEnd);
    expect(drag.target).toBe(0);
    expect(drag.next(segmentEnd)).toBe(0);
  });

  it("uses live footprints and clamps unreachable pointer targets across gaps and axis locks", () => {
    const blocker = { ...parcel, id: 2, x: 1, h: 2 };
    for (const drag of [
      setup([".....", "....."], parcel, [belt], [blocker]),
      setup([".. ..", ".. .."]),
      setup([".#...", "....."], { ...parcel, axis: Axis.Horizontal }),
    ]) {
      drag.aim(5, 0, 0);
      expect(drag.placements[drag.target].x).toBeLessThanOrEqual(1);
      expect(drag.exit).toBeUndefined();
      expect(drag.blocked).toBe(true);
    }
  });

  it("delivers only beyond the threshold with a matching flush face and an aligned finger", () => {
    const drag = setup(["...", "..."]);
    drag.aim(2.39, 0, 0);
    expect(drag.exit).toBeUndefined();
    drag.aim(2.41, 0, 0);
    expect(drag.exit).toEqual(belt);
    expect(drag.overshoot).toBeCloseTo(0.41);
    drag.aim(2.8, 0.55, 0);
    expect(drag.exit).toBeUndefined();
    const wide = setup(["...", "..."], { ...parcel, h: 2 });
    wide.aim(3, 0, 0);
    expect(wide.exit).toBeUndefined();
    const wrong = setup(["...", "..."], parcel, [{ ...belt, color: GiftColor.Blue }]);
    wrong.aim(3, 0, 0);
    expect(wrong.exit).toBeUndefined();
  });
});
