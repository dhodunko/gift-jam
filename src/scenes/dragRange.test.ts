import { describe, expect, it } from "vitest";
import { Board } from "../core";
import { Axis, GiftColor, Side, type GiftDef, type LevelData } from "../shared/types";
import { SmoothDrag } from "./smoothDrag";

const parcel: GiftDef = { id: 1, color: GiftColor.Red, x: 0, y: 0, w: 1, h: 1 };
const belt = { id: 1, color: parcel.color, side: Side.Right, offset: 0, width: 1 };

function setup(grid: string[], gift: GiftDef = parcel, exits: LevelData["exits"] = [], others: GiftDef[] = []) {
  const board = new Board({ id: 1, name: "Smooth drag", grid, gifts: [gift, ...others], exits, timeLimit: 0 });
  return new SmoothDrag(board.reachable(board.initial, gift.id), gift.axis);
}

describe("smooth drag", () => {
  it("follows fractional targets in open space and slides along a wall", () => {
    const drag = setup(["..#..", "..#..", "....."]);
    drag.aim(0.35, 0.25);
    expect(drag).toMatchObject({ x: 0.35, y: 0.25, blocked: false });
    drag.aim(4, 1.45);
    expect(drag).toMatchObject({ x: 1, y: 1.45, blocked: true });
    drag.aim(4, 2);
    expect(drag).toMatchObject({ x: 1, y: 2 });
    drag.aim(3.9, 2);
    expect(drag).toMatchObject({ x: 3.9, y: 2, blocked: false });
  });

  it.each(["#", " "])("does not tunnel diagonally past a %j or between corner-touching cells", tile => {
    const drag = setup([`.${tile}.`, "...", "..."]);
    drag.aim(2, 1.8);
    expect(drag).toMatchObject({ x: 0, y: 1.8 });
    // With the pointer already below the gap, it can cross the open row.
    drag.aim(2, 1.9);
    expect(drag).toMatchObject({ x: 2, y: 1.9 });
    const corners = setup([`.${tile}`, `${tile}.`]);
    corners.aim(1, 1);
    expect(corners).toMatchObject({ x: 0, y: 0 });
  });

  it("keeps a wide gift out of a one-cell opening on a diagonal sweep", () => {
    const drag = setup(["....", "##.#", "...."], { ...parcel, w: 2 });
    drag.aim(2.7, 2.9);
    expect(drag).toMatchObject({ x: 2, y: 0, blocked: true });
  });

  it("uses occupied cells of the moving L and the blocking plus", () => {
    const elbow = { ...parcel, w: 2, h: 2, cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }] };
    const plus = { ...parcel, id: 2, x: 2, w: 3, h: 3, cells: [
      { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 },
    ] };
    const drag = setup([".....", ".....", ".....", "....."], elbow, [], [plus]);
    drag.aim(0.7, 0);
    expect(drag).toMatchObject({ x: 0, y: 0 });
    drag.aim(0.7, 2);
    drag.aim(1, 2);
    expect(drag).toMatchObject({ x: 1, y: 2, blocked: false });
    drag.aim(2.4, 2);
    expect(drag).toMatchObject({ x: 2, y: 2, blocked: true });
    const movingPlus = setup(["..#..", ".....", ".....", "....."], { ...plus, x: 0 });
    movingPlus.aim(0.4, 0);
    expect(movingPlus.x).toBe(0);
    movingPlus.aim(0, 0.4);
    expect(movingPlus.y).toBe(0.4);
  });

  it.each([Axis.Horizontal, Axis.Vertical])("keeps axis %s locked during fractional movement", axis => {
    const drag = setup(["...", "..."], { ...parcel, axis });
    drag.aim(0.7, 0.8);
    expect(drag).toMatchObject(axis === Axis.Horizontal ? { x: 0.7, y: 0 } : { x: 0, y: 0.8 });
  });

  it("starts crossing only at a matching aligned exit and requires more than 0.4 cell", () => {
    const drag = setup(["...", "..."], parcel, [belt]);
    drag.aim(2.4, 0);
    expect(drag.x).toBe(2.4);
    expect(drag.exit).toBeUndefined();
    expect(drag.snap()).toMatchObject({ x: 2, y: 0 });
    drag.aim(2.41, 0);
    expect(drag.exit).toEqual(belt);
    drag.aim(1.8, 0.55);
    drag.aim(3, 0.55);
    expect(drag).toMatchObject({ x: 2, y: 0.55, exit: undefined });
    const wrong = setup(["..."], parcel, [{ ...belt, color: GiftColor.Blue }]);
    const narrow = setup(["...", "..."], { ...parcel, h: 2 }, [belt]);
    for (const blocked of [wrong, narrow]) {
      blocked.aim(3, 0);
      expect(blocked).toMatchObject({ x: 2, exit: undefined });
    }
  });

  it("checks both pointer coordinates before entering a single-width exit", () => {
    const drag = setup(["...", "..."], parcel, [belt]);
    drag.aim(3, 0.75);
    expect(drag).toMatchObject({ x: 2, y: 0.75, exit: undefined });
    drag.aim(3, 0.12);
    expect(drag).toMatchObject({ x: 2.8, y: 0, exit: belt });
  });

  it("allows fractional lanes through a wide recessed exit and clamps lateral motion outside", () => {
    const top = { ...belt, side: Side.Top, width: 2 };
    const drag = setup(["  .", "...", "..."], { ...parcel, y: 2 }, [top]);
    drag.aim(0.55, 0.59);
    expect(drag.exit).toEqual(top);
    expect(drag.snap()).toMatchObject({ x: 1, y: 1 });
    drag.aim(2, 0.59);
    expect(drag).toMatchObject({ x: 1, y: 0.59 });
    drag.aim(2, 1.5);
    drag.aim(2, 1.6);
    expect(drag).toMatchObject({ x: 2, y: 1.6, exit: undefined });
  });

  it("rounds the preview on release and falls back to the nearest reachable anchor", () => {
    const drag = setup(["..#..", "....."]);
    drag.aim(0.4, 0.2);
    expect(drag.snap()).toBe(drag.start);
    drag.aim(1.35, 0.7);
    expect(drag.snap()).toMatchObject({ x: 1, y: 1 });
    // Exercise the fallback with a sample whose rounded anchor is a hole.
    drag.x = 2.15;
    drag.y = 0.31;
    expect(drag.snap()).toMatchObject({ x: 2, y: 1 });
  });
});
