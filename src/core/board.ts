import { Axis, GameStatus, Side } from "../shared/types";
import type {
  Cell, ExitDef, GameState, GiftColor, GiftDef, GiftRemoval, GiftState, LevelData, Move, MoveResult,
} from "../shared/types";

const directions = [
  { x: -1, y: 0, side: Side.Left }, { x: 1, y: 0, side: Side.Right },
  { x: 0, y: -1, side: Side.Top }, { x: 0, y: 1, side: Side.Bottom },
];

export interface ReachablePlacement extends Cell {
  exits: ExitDef[];
}

export function copyGift(gift: GiftDef): GiftDef {
  return gift.cells ? { ...gift, cells: gift.cells.map(cell => ({ ...cell })) } : { ...gift };
}

export function giftsOfColor(state: GameState, color: GiftColor): number[] {
  const ids: number[] = [];
  for (const gift of state.gifts) {
    if (!gift.delivered && gift.color === color) ids.push(gift.id);
  }
  return ids;
}

interface ExitFace extends ExitDef {
  line: number;
}

interface Transition {
  state: GameState;
  result: MoveResult;
}

export class Board {
  private readonly grid: string[];
  private readonly exits: ExitFace[] = [];
  private readonly columns: number;
  readonly initial: GameState;

  constructor(level: LevelData) {
    this.grid = level.grid.slice();
    this.columns = this.grid.reduce((max, row) => Math.max(max, row.length), 0);
    for (const exit of level.exits) {
      const face = this.resolveExit(exit, this.columns);
      if (face) this.exits.push(face);
    }

    const remaining = [0, 0, 0, 0, 0];
    for (const gift of level.gifts) remaining[gift.color]++;
    this.initial = {
      levelId: level.id,
      status: level.gifts.length === 0 ? GameStatus.Won : GameStatus.Playing,
      gifts: level.gifts.map(gift => ({ ...copyGift(gift), delivered: false })),
      timeLeft: level.timeLimit,
      remaining,
      moves: 0,
    };
  }

  /** Whole-cell placements, including the start, in deterministic BFS order. */
  reachable(state: GameState, giftId: number): ReachablePlacement[] {
    const index = state.gifts.findIndex(gift => gift.id === giftId);
    const gift = state.gifts[index];
    if (state.status !== GameStatus.Playing || !gift || gift.delivered) return [];

    const occupancy = new Uint8Array(this.grid.length * this.columns);
    for (let row = 0; row < this.grid.length; row++) {
      for (let column = 0; column < this.columns; column++) {
        if (this.grid[row][column] !== ".") occupancy[row * this.columns + column] = 1;
      }
    }
    for (let i = 0; i < state.gifts.length; i++) {
      const other = state.gifts[i];
      if (i === index || other.delivered) continue;
      for (let y = 0; y < other.h; y++) {
        for (let x = 0; x < other.w; x++) {
          if (occupies(other, x, y)) occupancy[(other.y + y) * this.columns + other.x + x] = 1;
        }
      }
    }

    const allowed = directions.filter(direction => direction.x ? gift.axis !== Axis.Vertical : gift.axis !== Axis.Horizontal);
    const seen = new Uint8Array(occupancy.length);
    const placements: ReachablePlacement[] = [{ x: gift.x, y: gift.y, exits: [] }];
    seen[gift.y * this.columns + gift.x] = 1;
    for (let head = 0; head < placements.length; head++) {
      const anchor = placements[head];
      for (const direction of allowed) {
        const exit = this.matchExit(gift, anchor, direction, state.gifts);
        if (exit) {
          const { id, side, color, offset, width } = exit;
          anchor.exits.push({ id, side, color, offset, width });
        }
        const x = anchor.x + direction.x;
        const y = anchor.y + direction.y;
        const key = y * this.columns + x;
        if (x < 0 || y < 0 || x + gift.w > this.columns || y + gift.h > this.grid.length || seen[key]) continue;
        seen[key] = 1;
        let free = true;
        for (let row = 0; row < gift.h && free; row++) {
          for (let col = 0; col < gift.w; col++) {
            if (occupancy[(y + row) * this.columns + x + col] && occupies(gift, col, row)) {
              free = false;
              break;
            }
          }
        }
        if (free) placements.push({ x, y, exits: [] });
      }
    }
    return placements;
  }

  hasLegalMove(state: GameState): boolean {
    return state.gifts.some(gift => {
      if (gift.delivered) return false;
      const placements = this.reachable(state, gift.id);
      return placements.length > 1 || (placements[0]?.exits.length ?? 0) > 0;
    });
  }

  /** Clear the selected visible gifts as one board change. */
  removeGifts(state: GameState, giftIds: number[]): { state: GameState; result: GiftRemoval } {
    const result: GiftRemoval = { giftIds: [] };
    if (state.status !== GameStatus.Playing) return { state, result };
    const next = { ...state, remaining: state.remaining.slice(), gifts: state.gifts.slice() };
    for (let index = 0; index < next.gifts.length; index++) {
      const gift = next.gifts[index];
      if (gift.delivered || !giftIds.includes(gift.id)) continue;
      next.gifts[index] = { ...gift, delivered: true };
      next.remaining[gift.color]--;
      result.giftIds.push(gift.id);
    }
    if (!result.giftIds.length) return { state, result };
    if (next.gifts.every(gift => gift.delivered)) next.status = GameStatus.Won;
    return { state: next, result };
  }

  apply(state: GameState, move: Move): Transition {
    const giftIndex = state.gifts.findIndex(gift => gift.id === move.giftId);
    const gift = state.gifts[giftIndex];
    const from: Cell = gift ? { x: gift.x, y: gift.y } : { x: -1, y: -1 };
    const result: MoveResult = {
      giftId: move.giftId, from, to: { ...from }, exitId: -1, blocked: true, spawned: [],
    };
    if (state.status !== GameStatus.Playing || !gift || gift.delivered) return { state, result };

    if (move.to || move.deliver) {
      const { dx = 0, dy = 0 } = move;
      const direction = directions.find(direction => direction.x === dx && direction.y === dy);
      if (move.deliver && (move.dx !== undefined || move.dy !== undefined) && !direction) return { state, result };
      for (const anchor of this.reachable(state, gift.id)) {
        if (move.to && (anchor.x !== move.to.x || anchor.y !== move.to.y)) continue;
        const exit = move.deliver ? anchor.exits.find(exit => !direction || exit.side === direction.side) : undefined;
        if (move.deliver && !exit) continue;
        result.to.x = anchor.x;
        result.to.y = anchor.y;
        if (exit) result.exitId = exit.id;
        break;
      }
    } else {
      this.legacyMove(state, move, gift, giftIndex, result);
    }

    return this.finish(state, giftIndex, result);
  }

  /** Apply a placement already checked by reachable during solver expansion. */
  applyPlacement(state: GameState, giftIndex: number, anchor: Cell, exitId: number): Transition {
    const gift = state.gifts[giftIndex];
    return this.finish(state, giftIndex, {
      giftId: gift.id, from: { x: gift.x, y: gift.y }, to: { x: anchor.x, y: anchor.y },
      exitId, blocked: true, spawned: [],
    });
  }

  private legacyMove(state: GameState, move: Move, gift: GiftState, giftIndex: number, result: MoveResult): void {
    const { dx = 0, dy = 0 } = move;
    const horizontal = Math.abs(dx) === 1 && dy === 0;
    const vertical = Math.abs(dy) === 1 && dx === 0;
    if ((!horizontal && !vertical) || (horizontal && gift.axis === Axis.Vertical) ||
        (vertical && gift.axis === Axis.Horizontal)) return;
    if (move.steps !== undefined && (!Number.isInteger(move.steps) || move.steps < 1)) {
      return;
    }

    const direction = directions.find(direction => direction.x === dx && direction.y === dy)!;
    const to = result.to;
    const steps = move.steps ?? Infinity;
    for (let travelled = 0; travelled < steps; travelled++) {
      const exit = this.matchExit(gift, to, direction, state.gifts);
      if (exit) {
        result.exitId = exit.id;
        break;
      }
      if (!this.fits(gift, to.x + dx, to.y + dy, state.gifts, giftIndex)) break;
      to.x += dx;
      to.y += dy;
    }
  }

  private finish(state: GameState, giftIndex: number, result: MoveResult): Transition {
    const gift = state.gifts[giftIndex];
    const { from, to } = result;
    const delivered = result.exitId !== -1;
    if (!delivered && to.x === from.x && to.y === from.y) return { state, result };
    result.blocked = false;

    const next = { ...state, gifts: state.gifts.slice(), moves: state.moves + 1 };
    next.gifts[giftIndex] = { ...gift, x: to.x, y: to.y, delivered };
    if (delivered) {
      next.remaining = state.remaining.slice();
      next.remaining[gift.color]--;
      if (next.gifts.every(gift => gift.delivered)) next.status = GameStatus.Won;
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

  private matchExit(gift: GiftDef, anchor: Cell, direction: typeof directions[number], gifts: GiftState[]): ExitFace | undefined {
    const { side } = direction;
    const horizontal = side === Side.Left || side === Side.Right;
    const start = horizontal ? anchor.y : anchor.x;
    const end = start + (horizontal ? gift.h : gift.w);
    let line = horizontal ? anchor.x : anchor.y;
    if (side === Side.Right) line += gift.w - 1;
    if (side === Side.Bottom) line += gift.h - 1;
    const exit = this.exits.find(exit => exit.side === side && exit.line === line &&
      exit.color === gift.color && start >= exit.offset && end <= exit.offset + exit.width);
    if (!exit || !gift.cells) return exit;
    // An obstacle in the open corner of a shaped gift can still obstruct departure.
    for (const cell of gift.cells) {
      let x = cell.x + direction.x;
      let y = cell.y + direction.y;
      while (x >= 0 && y >= 0 && x < gift.w && y < gift.h) {
        const column = anchor.x + x;
        const row = anchor.y + y;
        if (this.grid[row]?.[column] !== "." || gifts.some(other =>
          other.id !== gift.id && !other.delivered &&
          column >= other.x && column < other.x + other.w && row >= other.y && row < other.y + other.h &&
          occupies(other, column - other.x, row - other.y))) return;
        x += direction.x;
        y += direction.y;
      }
    }
    return exit;
  }

  private fits(gift: GiftDef, x: number, y: number, gifts: GiftState[], movingIndex: number): boolean {
    const right = x + gift.w;
    const bottom = y + gift.h;
    for (let row = y; row < bottom; row++) {
      for (let column = x; column < right; column++) {
        if (occupies(gift, column - x, row - y) && this.grid[row]?.[column] !== ".") return false;
      }
    }
    for (let index = 0; index < gifts.length; index++) {
      const other = gifts[index];
      if (index === movingIndex || other.delivered) continue;
      for (let row = Math.max(y, other.y); row < Math.min(bottom, other.y + other.h); row++) {
        for (let col = Math.max(x, other.x); col < Math.min(right, other.x + other.w); col++) {
          if (occupies(gift, col - x, row - y) && occupies(other, col - other.x, row - other.y)) return false;
        }
      }
    }
    return true;
  }
}

function occupies(gift: GiftDef, x: number, y: number): boolean {
  return !gift.cells || gift.cells.some(cell => cell.x === x && cell.y === y);
}
