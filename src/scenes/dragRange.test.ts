import { describe, expect, it } from "vitest";
import { Board } from "../core";
import { Axis, GiftColor, Side, type GiftDef, type LevelData } from "../shared/types";
import { SmoothDrag } from "./smoothDrag";

const parcel: GiftDef = { id: 1, color: GiftColor.Red, x: 0, y: 0, w: 1, h: 1 };
const belt = { id: 1, color: parcel.color, side: Side.Right, offset: 0, width: 1 };

function setup(grid: string[], gift: GiftDef = parcel, exits: LevelData["exits"] = [], others: GiftDef[] = []) {
  const board = new Board({ id: 1, name: "Smooth drag", grid, gifts: [gift, ...others], exits, timeLimit: 0 });
  return new SmoothDrag(board.reachable(board.initial, gift.id), gift.axis, { grid, gift, gifts: board.initial.gifts });
}

describe("smooth drag", () => {
  it("keeps contact on tangent-only samples and distinguishes separate gifts after pulling away", () => {
    const drag = setup(["....", "....", "....", "....", "...."], parcel, [], [
      { ...parcel, id: 2, x: 2, h: 2 },
      { ...parcel, id: 3, x: 2, y: 3 },
    ]);
    drag.aim(3, 0.2);
    expect(drag.blockerKey).toBe("gift:2");
    drag.aim(3, 0.9);
    expect(drag.blocked).toBe(false);
    expect(drag.blockerKey).toBe("gift:2");
    drag.aim(4, 1.2);
    expect(drag.blockerKey).toBe("gift:2");
    drag.aim(3.9, 1.2);
    expect(drag.blockerKey).toBeUndefined();
    drag.aim(3.9, 3);
    drag.aim(5, 3);
    expect(drag.blockerKey).toBe("gift:3");
  });

  it("uses one board-edge key when contact is broken and re-made farther along the edge", () => {
    const drag = setup(["..", "..", ".."]);
    drag.aim(-2, 0.25);
    const key = drag.blockerKey;
    expect(key).toBeDefined();
    drag.aim(-1.8, 0.25);
    expect(drag.blockerKey).toBeUndefined();
    drag.aim(-1.8, 1.8);
    drag.aim(-2.3, 1.8);
    expect(drag.blockerKey).toBe(key);
  });
  it("follows fractional targets in open space and slides along a wall", () => {
    const drag = setup(["..#..", "..#..", "....."]);
    drag.aim(0.35, 0.25);
    expect(drag).toMatchObject({ x: 0.35, y: 0.25, blocked: false });
    drag.aim(4, 1.45);
    expect(drag).toMatchObject({ x: 1, y: 1.45, blocked: true });
    drag.aim(4, 2);
    expect(drag).toMatchObject({ x: 1, y: 2 });
    drag.aim(4.1, 2);
    expect(drag).toMatchObject({ y: 2, blocked: false });
    expect(drag.x).toBeCloseTo(1.1);
  });

  it("slides along a gift and pulls away on the first reverse sample despite overshoot", () => {
    const drag = setup([".....", ".....", "....."], parcel, [], [
      { ...parcel, id: 2, x: 2, h: 2 },
    ]);
    drag.aim(3, 0.2);
    drag.aim(4, 0.85);
    expect(drag).toMatchObject({ x: 1, y: 0.85, blocked: true });
    drag.aim(3.99, 0.93);
    expect(drag).toMatchObject({ y: 0.93, blocked: false });
    expect(drag.x).toBeCloseTo(0.99);
    drag.aim(3.98, 0.93);
    expect(drag.x).toBeCloseTo(0.98);
  });

  it("pulls away immediately after overshooting the board edge", () => {
    const drag = setup(["..", "..", ".."]);
    drag.aim(-2, 0.25);
    expect(drag).toMatchObject({ x: 0, y: 0.25, blocked: true });
    drag.aim(-1.99, 0.8);
    expect(drag).toMatchObject({ y: 0.8, blocked: false });
    expect(drag.x).toBeCloseTo(0.01);
  });

  it.each(["#", " "])("does not tunnel diagonally past a %j or between corner-touching cells", tile => {
    const drag = setup([`.${tile}.`, "...", "..."]);
    drag.aim(2, 1.8);
    // Only the part of the sample below the corner can move horizontally.
    const partialX = 2 * (1 - 1 / 1.8);
    expect(drag.x).toBeCloseTo(partialX);
    expect(drag.y).toBe(1.8);
    drag.aim(2, 1.9);
    expect(drag.x).toBeCloseTo(partialX);
    expect(drag.y).toBe(1.9);
    const corners = setup([`.${tile}`, `${tile}.`]);
    corners.aim(1, 1);
    expect(corners).toMatchObject({ x: 0, y: 0 });
  });

  it("slides around an inside corner along the dominant component", () => {
    const drag = setup(["..", ".#"]);
    drag.aim(0.3, 0.6);
    expect(drag).toMatchObject({ x: 0, y: 0.6, blocked: true });
    drag.aim(0.5, -0.2);
    expect(drag).toMatchObject({ y: 0, blocked: true });
    expect(drag.x).toBeCloseTo(0.05);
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
    expect(drag).toMatchObject({ x: 0, y: 2 });
    drag.aim(1.7, 2);
    expect(drag).toMatchObject({ x: 1, y: 2, blocked: false });
    drag.aim(3.4, 2);
    expect(drag).toMatchObject({ x: 2, y: 2, blocked: true });
    drag.aim(3.39, 2);
    expect(drag.x).toBeCloseTo(1.99);
    const movingPlus = setup(["..#..", ".....", ".....", "....."], { ...plus, x: 0 });
    movingPlus.aim(0.4, 0);
    expect(movingPlus.x).toBe(0);
    movingPlus.aim(0.4, 0.4);
    expect(movingPlus).toMatchObject({ x: 0, y: 0.4 });
  });

  it.each([Axis.Horizontal, Axis.Vertical])("keeps axis %s locked during fractional movement", axis => {
    const drag = setup(["...", "..."], { ...parcel, axis });
    drag.aim(0.7, 0.8);
    expect(drag).toMatchObject(axis === Axis.Horizontal ? { x: 0.7, y: 0 } : { x: 0, y: 0.8 });
  });

  it("requires the leading face to cross by 0.6 cell before delivery", () => {
    const drag = setup(["...", "..."], parcel, [belt]);
    expect(drag.aim(2.599, 0.2)).toBe(false);
    expect(drag).toMatchObject({ x: 2.599, y: 0.2, blocked: false });
    expect(drag.exit).toBeUndefined();
    expect(drag.snap()).toMatchObject({ x: 2, y: 0 });
    expect(drag.aim(2.6, 0.2)).toBe(true);
    expect(drag.exit).toEqual(belt);
    expect(drag.snap()).toMatchObject({ x: 2, y: 0 });
    expect(drag.aim(2.6, 0.2)).toBe(false);
    expect(drag.aim(2.6, 0.3)).toBe(false);
    expect(drag.exit).toEqual(belt);
    expect(drag.aim(2.59, 0.3)).toBe(false);
    expect(drag.exit).toBeUndefined();
  });

  it("keeps a mismatched or too-narrow exit solid", () => {
    const wrong = setup(["..."], parcel, [{ ...belt, color: GiftColor.Blue }]);
    const narrow = setup(["...", "..."], { ...parcel, h: 2 }, [belt]);
    for (const blocked of [wrong, narrow]) {
      blocked.aim(3, 0);
      expect(blocked).toMatchObject({ x: 2, exit: undefined });
    }
  });

  it("does not pull a gift toward an exact-width exit at any point in a drag", () => {
    const drag = setup(["...", "..."], parcel, [belt]);
    drag.aim(1.9, 0.23);
    expect(drag).toMatchObject({ x: 1.9, y: 0.23, blocked: false });
    drag.aim(3, 0.75);
    expect(drag).toMatchObject({ x: 2, y: 0.75, exit: undefined });
    expect(drag.snap()).toMatchObject({ x: 2, y: 1 });
    // A lateral-only adjustment can align a crossing for release, without auto-delivering.
    expect(drag.aim(3, 0.12)).toBe(false);
    expect(drag).toMatchObject({ x: 3, y: 0.12, exit: belt });
    expect(drag.aim(2.9, 0.21)).toBe(false);
    expect(drag).toMatchObject({ x: 2.9, y: 0.21, exit: belt });
    drag.aim(1.8, 0.75);
    expect(drag).toMatchObject({ x: 1.8, y: 0.75, exit: undefined });
  });

  it("returns to the board when the finger leaves a partially crossed exit sideways", () => {
    const drag = setup(["...", "..."], parcel, [belt]);
    expect(drag.aim(2.1, 0)).toBe(false);
    expect(drag.aim(50, 1)).toBe(false);
    expect(drag).toMatchObject({ x: 2, y: 1, exit: undefined, blocked: true });
    expect(drag.snap()).toMatchObject({ x: 2, y: 1 });
  });

  it("accepts a slightly off-axis aim even when a wall blocks the lateral offset", () => {
    const drag = setup(["..."], parcel, [belt]);
    expect(drag.aim(2.6, -0.2)).toBe(true);
    expect(drag).toMatchObject({ x: 2.6, y: 0, exit: belt });
  });

  it("reverses immediately after pressing against the side wall of a partial exit", () => {
    const drag = setup(["...", "..."], parcel, [belt]);
    drag.aim(2.2, -0.3);
    drag.aim(2.2, -0.4);
    drag.aim(2.2, -0.39);
    expect(drag.x).toBe(2.2);
    expect(drag.y).toBeCloseTo(0.01);
  });

  it("allows fractional lanes through a wide recessed exit and resumes board movement beside it", () => {
    const top = { ...belt, side: Side.Top, width: 2 };
    const drag = setup(["  .", "...", "..."], { ...parcel, y: 2 }, [top]);
    expect(drag.aim(0.55, 0.41)).toBe(false);
    expect(drag.exit).toBeUndefined();
    expect(drag.aim(0.55, 0.4)).toBe(true);
    expect(drag.exit).toEqual(top);
    expect(drag.snap()).toMatchObject({ x: 1, y: 1 });
    drag.aim(2, 0.4);
    expect(drag).toMatchObject({ x: 2, y: 0.4, blocked: false, exit: undefined });
    drag.aim(2, 1.5);
    drag.aim(2, 1.6);
    expect(drag).toMatchObject({ x: 2, y: 1.6, exit: undefined });
  });

  it("rounds the drag position on release and falls back to the nearest reachable anchor", () => {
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
