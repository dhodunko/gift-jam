import { describe, expect, it } from "vitest";
import { Axis, GameEvent, GameStatus, GiftColor, Side } from "../shared/types";
import type { ExitDef, GameState, GiftDef, LevelData, MoveResult } from "../shared/types";
import { Board, createGame, giftsOfColor, solve, solveFrom } from "./index";

const { Red, Blue } = GiftColor;

function gift(id = 1, overrides: Partial<GiftDef> = {}): GiftDef {
  return { id, color: Red, x: 0, y: 0, w: 1, h: 1, ...overrides };
}

function exit(overrides: Partial<ExitDef> = {}): ExitDef {
  return { id: 7, color: Red, side: Side.Right, offset: 0, width: 1, ...overrides };
}

function level(overrides: Partial<LevelData> = {}): LevelData {
  return { id: 1, name: "Core fixture", grid: ["...."], gifts: [gift()], exits: [exit()], timeLimit: 0, ...overrides };
}

const right = { giftId: 1, dx: 1, dy: 0 };
const left = { giftId: 1, dx: -1, dy: 0 };
const down = { giftId: 1, dx: 0, dy: 1 };

describe("free-path commands", () => {
  it("lists placements around corners and stays at the reached anchor for one move", () => {
    const input = level({ grid: [".#.", "..."] });
    const board = new Board(input);
    expect(board.reachable(board.initial, 1).map(({ x, y }) => [x, y]))
      .toEqual([[0, 0], [0, 1], [1, 1], [2, 1], [2, 0]]);
    const game = createGame(input);
    expect(game.apply({ giftId: 1, to: { x: 2, y: 0 } })).toMatchObject({ exitId: -1, blocked: false });
    expect(game.apply({ giftId: 1, to: { x: 2, y: 0 } }).blocked).toBe(true);
    expect(game.state().moves).toBe(1);
  });

  it("finds a matching exit around a corner or uses the requested anchor and side", () => {
    const input = level({ grid: [".#.", "..."], exits: [exit(), exit({ id: 8, side: Side.Top, offset: 2 })] });
    const game = createGame(input);
    expect(game.apply({ giftId: 1, deliver: true, to: { x: 0, y: 0 } }).blocked).toBe(true);
    expect(game.apply({ giftId: 1, deliver: true, to: { x: 2, y: 0 }, dx: 0, dy: -1 }).exitId).toBe(8);
    expect(createGame(input).apply({ giftId: 1, deliver: true, dx: 1, dy: 1 }).blocked).toBe(true);
    expect(createGame(input).apply({ giftId: 1, deliver: true }).exitId).toBe(7);
    expect(game.state()).toMatchObject({ moves: 1, status: GameStatus.Won });
  });

  it.each([
    { grid: [".#.", "..."], gifts: [gift(1, { axis: Axis.Horizontal })] },
    { grid: [". .", ". ."] },
    { grid: ["...", "..."], gifts: [gift(), gift(2, { x: 1, h: 2 })] },
    { grid: [".#.", "..."], gifts: [gift(1, { h: 2 })] },
  ])("rejects an unreachable anchor and a matching but unreachable exit", (overrides) => {
    const game = createGame(level(overrides));
    expect(game.apply({ giftId: 1, to: { x: 2, y: 0 } }).blocked).toBe(true);
    expect(game.apply({ giftId: 1, deliver: true }).blocked).toBe(true);
    expect(game.state().moves).toBe(0);
  });

  it("requires room for the whole shaped gift to pass through its exit", () => {
    const elbow = gift(1, { w: 2, h: 2, cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }] });
    const input = level({ grid: ["..", ".."], gifts: [elbow, gift(2, { x: 1 })], exits: [exit({ width: 2 })] });
    const game = createGame(input);
    expect(game.apply({ giftId: 1, deliver: true }).blocked).toBe(true);
    expect(game.apply(right).blocked).toBe(true);
    expect(game.apply({ giftId: 2, deliver: true }).blocked).toBe(false);
    expect(game.apply({ giftId: 1, deliver: true }).exitId).toBe(7);
  });

  it("fits L and plus footprints by occupied cells and detaches those cells in snapshots", () => {
    const elbow = [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }];
    const input = level({ grid: [".....", "....."], gifts: [
      gift(1, { w: 2, h: 2, cells: elbow }), gift(2, { x: 3, color: Blue }),
    ] });
    const game = createGame(input);
    game.state().gifts[0].cells![0].x = 99;
    expect(game.apply({ giftId: 1, to: { x: 2, y: 0 } }).blocked).toBe(false);
    expect(game.apply({ giftId: 1, to: { x: 3, y: 0 } }).blocked).toBe(true);
    const plus = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }];
    const cross = createGame(level({ grid: ["#....", ".....", "....#"], gifts: [gift(1, { w: 3, h: 3, cells: plus })] }));
    expect(cross.apply({ giftId: 1, to: { x: 2, y: 0 } }).blocked).toBe(false);
  });
});

describe("free movement", () => {
  it("stops exactly at the requested cell, even when more cells are open", () => {
    const game = createGame(level());
    expect(game.apply({ ...right, steps: 1 })).toMatchObject({ to: { x: 1, y: 0 }, blocked: false });
    expect(game.apply({ ...right, steps: 1 })).toMatchObject({ to: { x: 2, y: 0 }, blocked: false });
    expect(game.state().moves).toBe(2);
  });

  it("requires a step beyond the outer face to deliver", () => {
    const game = createGame(level());
    expect(game.apply({ ...right, steps: 3 })).toMatchObject({ to: { x: 3, y: 0 }, exitId: -1, blocked: false });
    expect(game.state().status).toBe(GameStatus.Playing);
    expect(game.apply({ ...right, steps: 0 })).toMatchObject({ exitId: -1, blocked: true });
    expect(game.apply({ ...right, steps: 1 })).toMatchObject({ to: { x: 3, y: 0 }, exitId: 7, blocked: false });
    expect(game.state()).toMatchObject({ status: GameStatus.Won, moves: 2 });
  });

  it("delivers in one command when the drag reaches beyond the face", () => {
    const game = createGame(level());
    expect(game.apply({ ...right, steps: 4 })).toMatchObject({ to: { x: 3, y: 0 }, exitId: 7 });
    expect(game.state().moves).toBe(1);
  });

  it.each([
    ["hole", ["..#.."], [gift()], exit()],
    ["outside gap", [".. .."], [gift()], exit()],
    ["other gift", ["....."], [gift(), gift(2, { x: 2 })], exit()],
    ["foreign exit", [".."], [gift()], exit({ color: Blue })],
  ] as const)("stops an oversized drag at a %s and bumps on the next drag", (_obstacle, grid, gifts, conveyor) => {
    const game = createGame(level({ grid: [...grid], gifts: [...gifts], exits: [conveyor] }));
    expect(game.apply({ ...right, steps: 20 })).toMatchObject({ to: { x: 1, y: 0 }, exitId: -1, blocked: false });
    expect(game.apply({ ...right, steps: 20 })).toMatchObject({ to: { x: 1, y: 0 }, exitId: -1, blocked: true });
    expect(game.state().moves).toBe(1);
  });

  it("bumps on invalid step counts without changing state", () => {
    const game = createGame(level());
    const before = game.state();
    for (const steps of [0, -1, 1.5, Infinity, NaN]) {
      expect(game.apply({ ...right, steps })).toMatchObject({ blocked: true, exitId: -1 });
    }
    expect(game.state()).toEqual(before);
  });
});

describe("sliding and exits", () => {
  it("slides the full footprint up to a gift and ignores its own overlapping cells", () => {
    const game = createGame(level({
      grid: [".......", "......."],
      gifts: [gift(1, { w: 2, h: 2 }), gift(2, { x: 5, y: 1 })],
    }));
    expect(game.apply(right)).toMatchObject({ from: { x: 0, y: 0 }, to: { x: 3, y: 0 }, exitId: -1, blocked: false });
    expect(game.apply(right)).toMatchObject({ from: { x: 3, y: 0 }, to: { x: 3, y: 0 }, blocked: true, spawned: [] });
    expect(game.state().moves).toBe(1);
  });

  it("accepts only unit commands allowed by the gift axis", () => {
    const game = createGame(level({ grid: ["....", "...."], gifts: [gift(1, { axis: Axis.Horizontal })] }));
    for (const move of [down, { ...right, dx: 2 }, { ...right, dx: 0 }, { ...right, dy: 1 }, { ...right, dx: NaN }]) {
      expect(game.apply(move)).toMatchObject({ blocked: true, exitId: -1 });
    }
    expect(game.apply({ ...right, giftId: 99 })).toEqual({
      giftId: 99, from: { x: -1, y: -1 }, to: { x: -1, y: -1 }, exitId: -1, blocked: true, spawned: [],
    });
    expect(game.apply(right).exitId).toBe(7);
  });

  it.each([
    ["foreign", exit({ color: Blue, width: 2 })],
    ["partial", exit({ offset: 1, width: 2 })],
    ["narrow", exit()],
  ])("stops at a %s exit", (_name, conveyor) => {
    const game = createGame(level({ grid: ["....", "....", "...."], gifts: [gift(1, { h: 2 })], exits: [conveyor] }));
    expect(game.apply(right)).toMatchObject({ to: { x: 3, y: 0 }, exitId: -1, blocked: false });
    expect(game.apply(right).blocked).toBe(true);
  });

  it("uses gift height on a side exit and delivers a flush gift immediately", () => {
    const game = createGame(level({
      grid: ["....", "....", "...."], gifts: [gift(1, { x: 1, y: 1, w: 3, h: 2 })],
      exits: [exit({ offset: 1, width: 2 })],
    }));
    expect(game.apply(right)).toMatchObject({ from: { x: 1, y: 1 }, to: { x: 1, y: 1 }, exitId: 7, blocked: false });
    expect(game.state()).toMatchObject({ status: GameStatus.Won, moves: 1 });
  });

  it("uses gift width on a bottom exit and keeps the last legal anchor", () => {
    const game = createGame(level({
      grid: ["....", "....", "....", "...."], gifts: [gift(1, { x: 1, w: 2, h: 3, axis: Axis.Vertical })],
      exits: [exit({ side: Side.Bottom, offset: 1, width: 2 })],
    }));
    expect(game.apply(right).blocked).toBe(true);
    expect(game.apply(down)).toMatchObject({ to: { x: 1, y: 1 }, exitId: 7, blocked: false });
  });

  it.each(["#", " "])("stops at an interior %s before a nearer exit island", tile => {
    const game = createGame(level({ grid: [`..${tile}..`] }));
    expect(game.apply(right)).toMatchObject({ to: { x: 1, y: 0 }, exitId: -1 });
    expect(game.apply(right).blocked).toBe(true);
  });

  it("finds aligned inset faces through spaces and missing cells", () => {
    const game = createGame(level({ grid: ["....", "..  ", ".."], gifts: [gift(1, { y: 1, h: 2 })],
      exits: [exit({ offset: 1, width: 2 })],
    }));
    expect(game.apply(right)).toMatchObject({ to: { x: 1, y: 1 }, exitId: 7 });
  });

  it.each([["misaligned faces", ["..", "..."]], ["a wall in front", ["..#", ".."]], ["an empty lane", ["..", "  "]]])(
    "rejects a conveyor with %s even for a one-lane gift", (_name, grid) => {
      const game = createGame(level({ grid, exits: [exit({ width: 2 })] }));
      expect(game.apply(right)).toMatchObject({ to: { x: 1, y: 0 }, exitId: -1 });
    },
  );

  it("scans from the top and left across outside spaces", () => {
    const game = createGame(level({ grid: ["", " ..", " .."], gifts: [gift(1, { x: 2, y: 2 })],
      exits: [exit({ side: Side.Left, offset: 2 }), exit({ id: 8, side: Side.Top, offset: 2 })],
    }));
    expect(game.apply({ ...down, dy: -1 })).toMatchObject({ to: { x: 2, y: 1 }, exitId: 8 });
    const leftGame = createGame(level({ grid: ["", " ..", " .."], gifts: [gift(1, { x: 2, y: 2 })],
      exits: [exit({ side: Side.Left, offset: 2 })],
    }));
    expect(leftGame.apply(left)).toMatchObject({ to: { x: 1, y: 2 }, exitId: 7 });
  });
});

describe("legacy level data", () => {
  it("ignores queued gifts and colour goals and requires every starting gift to exit", () => {
    const goals = [{ color: Red, count: 1 }];
    const spawns = [{ gift: gift(3) }];
    const input = level({
      grid: ["....", "...."], gifts: [gift(), gift(2, { y: 1 })], exits: [exit({ width: 2 })],
      timeLimit: 30, goals, spawns, twist: { goals, spawns, timeLimit: 99 },
    });
    const game = createGame(input);

    expect(game.state()).toMatchObject({ timeLeft: 30, remaining: [2, 0, 0, 0, 0] });
    expect(game.apply(right)).toMatchObject({ exitId: 7, spawned: [] });
    expect(game.state()).toMatchObject({ status: GameStatus.Playing, remaining: [1, 0, 0, 0, 0] });
    expect(game.apply({ ...right, giftId: 2 })).toMatchObject({ exitId: 7, spawned: [] });
    expect(game.state()).toMatchObject({ status: GameStatus.Won, remaining: [0, 0, 0, 0, 0] });
    expect(game.state().gifts.map(item => item.id)).toEqual([1, 2]);
    expect(solve(input, 2)).toEqual([{ giftId: 1, deliver: true }, { giftId: 2, deliver: true }]);
  });
});

describe("events and timer", () => {
  it("emits bumps and orders delivery, state and win before ignoring terminal commands", () => {
    const game = createGame(level({ timeLimit: 5 }));
    const events: GameEvent[] = [];
    for (const event of [GameEvent.MoveApplied, GameEvent.Delivered, GameEvent.StateChanged, GameEvent.LevelWon, GameEvent.LevelLost]) {
      game.on(event, () => events.push(event));
    }
    game.apply(left);
    expect(events).toEqual([GameEvent.MoveApplied]);
    game.apply(right);
    expect(events).toEqual([GameEvent.MoveApplied, GameEvent.MoveApplied, GameEvent.Delivered, GameEvent.StateChanged, GameEvent.LevelWon]);
    expect(game.apply(left)).toMatchObject({ blocked: true, exitId: -1, spawned: [] });
    expect(game.apply(right).blocked).toBe(true);
    game.tick(99);
    game.addTime(30);
    expect(events).toHaveLength(5);
    expect(game.state()).toMatchObject({ status: GameStatus.Won, timeLeft: 5, moves: 1 });
  });

  it("isolates inputs, snapshots and each listener's payload", () => {
    const input = level({ grid: ["....", "...."], gifts: [gift(), gift(2, { y: 1 })], exits: [exit({ width: 2 })] });
    const game = createGame(input);
    input.grid[0] = "#";
    input.gifts[0].x = 99;
    input.exits[0].color = Blue;

    const initial = game.state();
    const moveEvents: MoveResult[] = [];
    const stateEvents: GameState[] = [];
    game.on(GameEvent.MoveApplied, payload => {
      const result = payload as MoveResult;
      result.from.x = 99;
      result.to.x = 99;
      result.spawned.push(gift(3));
    });
    game.on(GameEvent.MoveApplied, payload => moveEvents.push(payload as MoveResult));
    game.on(GameEvent.Delivered, payload => moveEvents.push(payload as MoveResult));
    game.on(GameEvent.StateChanged, payload => {
      const state = payload as GameState;
      state.gifts[0].x = 99;
      state.remaining[Red] = 99;
    });
    game.on(GameEvent.StateChanged, payload => stateEvents.push(payload as GameState));

    const result = game.apply(right);
    expect(result).toMatchObject({ from: { x: 0 }, to: { x: 3 }, spawned: [] });
    result.to.x = 99;
    expect(moveEvents[0]).toEqual(moveEvents[1]);
    expect(moveEvents[0]).toMatchObject({ to: { x: 3 }, spawned: [] });
    game.apply({ ...right, giftId: 2 });
    expect(stateEvents[0]).toMatchObject({ gifts: [{ x: 3 }, { x: 0, delivered: false }], remaining: [1, 0, 0, 0, 0] });
    expect(initial.gifts[0]).toMatchObject({ x: 0, delivered: false });
    const won = game.state();
    won.gifts[0].x = 99;
    won.remaining[0] = 99;
    expect(game.state()).toMatchObject({ status: GameStatus.Won, gifts: [{ x: 3 }, { x: 3 }], remaining: [0, 0, 0, 0, 0] });
  });

  it("consumes valid time, loses once per expiry and revives with added time", () => {
    const game = createGame(level({ timeLimit: 3 }));
    const events: string[] = [];
    game.on(GameEvent.MoveApplied, () => events.push("move"));
    game.on(GameEvent.StateChanged, payload => events.push(`time ${(payload as GameState).timeLeft}`));
    game.on(GameEvent.LevelLost, () => events.push("lost"));
    for (const invalid of [0, -1, Infinity, -Infinity, NaN]) {
      game.tick(invalid);
      game.addTime(invalid);
    }
    game.addTime(1);
    game.tick(0.5);
    game.tick(9);
    game.tick(1);
    expect(game.state()).toMatchObject({ timeLeft: 0, status: GameStatus.Lost });
    expect(game.apply(right).blocked).toBe(true);
    expect(game.apply(right).blocked).toBe(true);
    game.addTime(30);
    expect(game.state()).toMatchObject({ timeLeft: 30, status: GameStatus.Playing });
    expect(game.apply(right).exitId).toBe(7);
    expect(events).toEqual(["time 4", "time 3.5", "time 0", "lost", "time 30", "move", "time 30"]);
  });

  it("ignores timer commands on untimed levels", () => {
    const game = createGame(level());
    const events: unknown[] = [];
    game.on(GameEvent.StateChanged, payload => events.push(payload));
    game.on(GameEvent.LevelLost, payload => events.push(payload));
    game.tick(100);
    game.addTime(30);
    expect(game.state()).toMatchObject({ timeLeft: 0, status: GameStatus.Playing });
    expect(events).toEqual([]);
  });
});

describe("solver", () => {
  it("finds a deterministic shortest replay with a bounded expansion budget", () => {
    const input = level({ grid: [".", "."], timeLimit: 1, gifts: [gift(), gift(2, { y: 1 })], exits: [exit({ width: 2 })] });
    expect(solve(input, 0)).toBeNull();
    expect(solve(input, 1)).toBeNull();
    const path = solve(input, 2);
    expect(path).toEqual([{ giftId: 1, deliver: true }, { giftId: 2, deliver: true }]);
    expect(solve(input, 100)).toEqual(path);
    const game = createGame(input);
    for (const move of path ?? []) expect(game.apply(move).blocked).toBe(false);
    expect(game.state().status).toBe(GameStatus.Won);
  });

  it("breaks gift ties by ascending ID", () => {
    const input = level({ grid: ["....", "...."], gifts: [gift(4, { y: 1 }), gift(1)],
      exits: [exit({ width: 2 }), exit({ id: 8, side: Side.Left, width: 2 })],
    });
    expect(solve(input, 20)).toEqual([{ giftId: 1, deliver: true }, { giftId: 4, deliver: true }]);
  });

  it("finds a shortest route that needs a gift parked before either can deliver", () => {
    const input = level({ grid: ["..", ".."], gifts: [gift(), gift(2, { x: 1, color: Blue })],
      exits: [exit(), exit({ id: 8, side: Side.Left, color: Blue })],
    });
    const path = solve(input, 20);
    expect(path).toHaveLength(3);
    expect(path?.[0].to?.y).toBe(1);
    const replay = createGame(input);
    for (const move of path ?? []) expect(replay.apply(move).blocked).toBe(false);
    expect(replay.state()).toMatchObject({ status: GameStatus.Won, moves: 3 });
  });

  it("handles an already-won start and exhausts an impossible board with cycles", () => {
    const complete = level({ gifts: [] });
    expect(createGame(complete).state().status).toBe(GameStatus.Won);
    expect(solve(complete, 0)).toEqual([]);
    expect(solve(level({ exits: [exit({ color: Blue })] }), 100)).toBeNull();
  });
});

describe("booster board removals", () => {
  it("clears visible gifts of a colour together, ignores legacy spawns and solves from the new board", () => {
    const input = level({
      grid: ["..", ".."],
      gifts: [gift(1), gift(2, { x: 1 }), gift(3, { color: Blue, y: 1 })],
      spawns: [{ gift: gift(4, { w: 2 }) }],
      exits: [exit({ side: Side.Top, width: 2 }), exit({ id: 8, color: Blue, side: Side.Bottom })],
    });
    const board = new Board(input);
    expect(giftsOfColor(board.initial, Red)).toEqual([1, 2]);
    const { state, result } = board.removeGifts(board.initial, [2, 2, 1, 4, 90]);
    expect(result.giftIds).toEqual([1, 2]);
    expect(board.initial.gifts.every(gift => !gift.delivered)).toBe(true);
    expect(state).toMatchObject({ moves: 0, remaining: [0, 1, 0, 0, 0] });
    expect(giftsOfColor(state, Red)).toEqual([]);
    const solution = solveFrom(board, state, 50);
    expect(solution?.map(move => move.giftId)).toEqual([3]);

    const game = createGame(input);
    const events: GameEvent[] = [];
    for (const event of [GameEvent.MoveApplied, GameEvent.StateChanged, GameEvent.LevelWon]) {
      game.on(event, () => events.push(event));
    }
    game.removeGifts([1, 2]);
    expect(game.apply({ giftId: 1, deliver: true }).blocked).toBe(true);
    expect(game.removeGifts([1, 3, 4]).giftIds).toEqual([3]);
    expect(game.state()).toMatchObject({ status: GameStatus.Won, moves: 0 });
    expect(game.removeGifts([4]).giftIds).toEqual([]);
    expect(events).toEqual([GameEvent.StateChanged, GameEvent.MoveApplied, GameEvent.StateChanged, GameEvent.LevelWon]);
  });

  it("loses when the remaining gift has no legal move and cannot revive with time", () => {
    const game = createGame(level({
      grid: [". ."], gifts: [gift(), gift(2, { color: Blue, x: 2 })],
      exits: [exit({ side: Side.Left })], timeLimit: 20,
    }));
    const lost: GameStatus[] = [];
    game.on(GameEvent.LevelLost, state => lost.push((state as GameState).status));
    expect(game.removeGifts([1]).giftIds).toEqual([1]);
    expect(game.isDeadlocked()).toBe(true);
    game.addTime(30);
    expect(game.state()).toMatchObject({ status: GameStatus.Lost, timeLeft: 20 });
    expect(lost).toEqual([GameStatus.Lost]);
  });
});
