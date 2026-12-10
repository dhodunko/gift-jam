import { Axis, GameStatus, Side } from "../shared/types";
import type {
  Cell, ExitDef, GameState, GiftDef, GiftState, LevelData, Move, MoveResult,
} from "../shared/types";

interface ExitFace extends ExitDef {
  line: number;
}

export interface PuzzleState extends GameState {
  queueCursor: number;
}

interface Transition {
  state: PuzzleState;
  result: MoveResult;
}

export class Board {
  private readonly grid: string[];
  private readonly exits: ExitFace[] = [];
  private readonly queue: GiftDef[];
  readonly initial: PuzzleState;

  constructor(level: LevelData) {
    this.grid = level.grid.slice();
    this.queue = (level.spawns ?? []).map(({ gift }) => ({ ...gift }));
    const columns = this.grid.reduce((max, row) => Math.max(max, row.length), 0);
    for (const exit of level.exits) {
      const face = this.resolveExit(exit, columns);
      if (face) this.exits.push(face);
    }

    const remaining = [0, 0, 0, 0, 0];
    if (level.goals) {
      for (const goal of level.goals) remaining[goal.color] = goal.count;
    } else {
      for (const gift of [...level.gifts, ...this.queue]) remaining[gift.color]++;
    }
    this.initial = {
      levelId: level.id,
      status: remaining.every(count => count === 0) ? GameStatus.Won : GameStatus.Playing,
      gifts: level.gifts.map(gift => ({ ...gift, delivered: false })),
      timeLeft: level.timeLimit,
      remaining,
      moves: 0,
      queueCursor: 0,
    };
  }

  apply(state: PuzzleState, move: Move): Transition {
    const giftIndex = state.gifts.findIndex(gift => gift.id === move.giftId);
    const gift = state.gifts[giftIndex];
    const from: Cell = gift ? { x: gift.x, y: gift.y } : { x: -1, y: -1 };
    const result: MoveResult = {
      giftId: move.giftId, from, to: { ...from }, exitId: -1, blocked: true, spawned: [],
    };
    if (state.status !== GameStatus.Playing || !gift || gift.delivered) return { state, result };

    const { dx, dy } = move;
    const horizontal = Math.abs(dx) === 1 && dy === 0;
    const vertical = Math.abs(dy) === 1 && dx === 0;
    if ((!horizontal && !vertical) || (horizontal && gift.axis === Axis.Vertical) ||
        (vertical && gift.axis === Axis.Horizontal)) return { state, result };
    if (move.steps !== undefined && (!Number.isInteger(move.steps) || move.steps < 1)) {
      return { state, result };
    }

    const side = horizontal ? (dx < 0 ? Side.Left : Side.Right) : (dy < 0 ? Side.Top : Side.Bottom);
    const to = result.to;
    const steps = move.steps ?? Infinity;
    for (let travelled = 0; travelled < steps; travelled++) {
      const exit = this.matchExit(gift, to, side);
      if (exit) {
        result.exitId = exit.id;
        break;
      }
      if (!this.fits(gift, to.x + dx, to.y + dy, state.gifts, giftIndex)) break;
      to.x += dx;
      to.y += dy;
    }

    const delivered = result.exitId !== -1;
    if (!delivered && to.x === from.x && to.y === from.y) return { state, result };
    result.blocked = false;

    const next = { ...state, gifts: state.gifts.slice(), moves: state.moves + 1 };
    next.gifts[giftIndex] = { ...gift, x: to.x, y: to.y, delivered };
    if (delivered) {
      next.remaining = state.remaining.slice();
      next.remaining[gift.color] = Math.max(0, next.remaining[gift.color] - 1);
      if (next.remaining.every(count => count === 0)) next.status = GameStatus.Won;
    }
    if (next.status === GameStatus.Playing) {
      while (next.queueCursor < this.queue.length) {
        const queued = this.queue[next.queueCursor];
        if (!this.fits(queued, queued.x, queued.y, next.gifts, -1)) break;
        next.gifts.push({ ...queued, delivered: false });
        result.spawned.push({ ...queued });
        next.queueCursor++;
      }
    }
    return { state: next, result };
  }

  private resolveExit(exit: ExitDef, columns: number): ExitFace | undefined {
    const horizontal = exit.side === Side.Left || exit.side === Side.Right;
    const laneCount = horizontal ? this.grid.length : columns;
    const depth = horizontal ? columns : this.grid.length;
    const end = exit.offset + exit.width;
    if (!Number.isInteger(exit.offset) || !Number.isInteger(exit.width) ||
        exit.offset < 0 || exit.width < 1 || end > laneCount) return;

    const reversed = exit.side === Side.Right || exit.side === Side.Bottom;
    let line = -1;
    for (let lane = exit.offset; lane < end; lane++) {
      let found = false;
      for (let step = 0; step < depth; step++) {
        const coordinate = reversed ? depth - step - 1 : step;
        const tile = horizontal ? this.grid[lane][coordinate] : this.grid[coordinate][lane];
        if (tile === undefined || tile === " ") continue;
        if (tile !== "." || (line !== -1 && coordinate !== line)) return;
        line = coordinate;
        found = true;
        break;
      }
      if (!found) return;
    }
    return { ...exit, line };
  }

  private matchExit(gift: GiftDef, anchor: Cell, side: Side): ExitFace | undefined {
    const horizontal = side === Side.Left || side === Side.Right;
    const start = horizontal ? anchor.y : anchor.x;
    const end = start + (horizontal ? gift.h : gift.w);
    let line = horizontal ? anchor.x : anchor.y;
    if (side === Side.Right) line += gift.w - 1;
    if (side === Side.Bottom) line += gift.h - 1;
    return this.exits.find(exit => exit.side === side && exit.line === line &&
      exit.color === gift.color && start >= exit.offset && end <= exit.offset + exit.width);
  }

  private fits(gift: GiftDef, x: number, y: number, gifts: GiftState[], movingIndex: number): boolean {
    const right = x + gift.w;
    const bottom = y + gift.h;
    for (let row = y; row < bottom; row++) {
      for (let column = x; column < right; column++) {
        if (this.grid[row]?.[column] !== ".") return false;
      }
    }
    for (let index = 0; index < gifts.length; index++) {
      const other = gifts[index];
      if (index === movingIndex || other.delivered) continue;
      if (x < other.x + other.w && right > other.x && y < other.y + other.h && bottom > other.y) return false;
    }
    return true;
  }
}
