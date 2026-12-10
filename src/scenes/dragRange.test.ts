import { describe, expect, it } from "vitest";
import { Axis, GameStatus, GiftColor, Side, type GameState, type GiftState, type LevelData } from "../shared/types";
import { dragRange } from "./dragRange";

const parcel: GiftState = {
  id: 1, color: GiftColor.Red, x: 2, y: 1, w: 1, h: 1, delivered: false,
};

function setup(grid: string[], gift: GiftState, exits: LevelData["exits"] = [], others: GiftState[] = []) {
  const level: LevelData = { id: 1, name: "Drag range", grid, gifts: [gift], exits, timeLimit: 0 };
  const state: GameState = {
    levelId: 1, status: GameStatus.Playing, gifts: [gift, ...others], timeLeft: 0, remaining: [1], moves: 0,
  };
  return { level, state };
}

describe("dragRange", () => {
  it("uses live gift positions, stopping at active gifts and passing delivered gifts", () => {
    const gift = { ...parcel, x: 3, w: 2 };
    const gone = { ...parcel, id: 2, x: 1, delivered: true };
    const blocker = { ...parcel, id: 3, x: 6 };
    const { level, state } = setup(["........", "........"], gift, [], [gone, blocker]);
    level.gifts = [parcel, { ...blocker, x: 7 }];
    expect(dragRange(level, state, gift, true)).toEqual({
      negative: { cells: 3, canExit: false }, positive: { cells: 1, canExit: false },
    });
  });

  it("checks the full leading strip and stops at holes and gaps between islands", () => {
    const gift = { ...parcel, h: 2 };
    const { level, state } = setup([".....", ".... ..", ".#....."], gift);
    expect(dragRange(level, state, gift, true)).toEqual({
      negative: { cells: 0, canExit: false }, positive: { cells: 1, canExit: false },
    });
  });

  it("allows both matching horizontal exits on a recessed face and a flush edge", () => {
    const gift = { ...parcel, h: 2 };
    const { level, state } = setup(["......", " .....", " ....."], gift, [
      { id: 1, color: gift.color, side: Side.Left, offset: 1, width: 2 },
      { id: 2, color: gift.color, side: Side.Right, offset: 1, width: 2 },
    ]);
    expect(dragRange(level, state, gift, true)).toEqual({
      negative: { cells: 1, canExit: true }, positive: { cells: 3, canExit: true },
    });
  });

  it("rejects wrong colours, narrow and offset exits, and mismatched lane faces", () => {
    const gift = { ...parcel, w: 2 };
    const { level, state } = setup([".....", ".....", "....."], gift, [
      { id: 1, color: GiftColor.Blue, side: Side.Top, offset: 2, width: 2 },
      { id: 2, color: gift.color, side: Side.Bottom, offset: 2, width: 1 },
      { id: 3, color: gift.color, side: Side.Bottom, offset: 3, width: 2 },
      { id: 4, color: gift.color, side: Side.Top, offset: 0, width: 4 },
    ]);
    level.grid = [" ....", ".....", "....."];
    expect(dragRange(level, state, gift, false)).toEqual({
      negative: { cells: 1, canExit: false }, positive: { cells: 1, canExit: false },
    });
  });

  it("honours axis locks and reports an exit when the gift already touches it", () => {
    const gift = { ...parcel, axis: Axis.Vertical };
    const { level, state } = setup([".....", "....."], gift, [
      { id: 1, color: gift.color, side: Side.Bottom, offset: 2, width: 2 },
    ]);
    expect(dragRange(level, state, gift, true)).toEqual({
      negative: { cells: 0, canExit: false }, positive: { cells: 0, canExit: false },
    });
    expect(dragRange(level, state, gift, false)).toEqual({
      negative: { cells: 1, canExit: false }, positive: { cells: 0, canExit: true },
    });
  });

  it("cannot reach a matching exit through a gap or another gift", () => {
    const active = { ...parcel, id: 2, x: 4 };
    const { level, state } = setup([".......", " ......"], parcel, [
      { id: 1, color: parcel.color, side: Side.Right, offset: 1, width: 1 },
    ], [active]);
    expect(dragRange(level, state, parcel, true).positive).toEqual({ cells: 1, canExit: false });
    level.grid[1] = " ... ..";
    active.delivered = true;
    expect(dragRange(level, state, parcel, true).positive).toEqual({ cells: 1, canExit: false });
  });
});
