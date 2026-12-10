import type { ReachablePlacement } from "../core/board";
import type { GiftDef, GiftState } from "../shared/types";

export interface DragObstacles {
  grid: readonly string[];
  gift: GiftDef;
  gifts: readonly GiftState[];
}

/** Indexed Core placements for one pickup. Missing anchors are outside the reachable region. */
export class DragRange {
  private readonly columns: number;
  private readonly anchors: (ReachablePlacement | undefined)[];

  constructor(readonly placements: readonly ReachablePlacement[], private readonly obstacles?: DragObstacles) {
    let maxX = 0;
    let maxY = 0;
    for (const { x, y } of placements) {
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    this.columns = maxX + 1;
    this.anchors = new Array(this.columns * (maxY + 1));
    for (const anchor of placements) this.anchors[anchor.y * this.columns + anchor.x] = anchor;
  }

  at(x: number, y: number): ReachablePlacement | undefined {
    if (x < 0 || x >= this.columns || y < 0) return;
    return this.anchors[y * this.columns + x];
  }

  along(horizontal: boolean, along: number, lateral: number): ReachablePlacement | undefined {
    return horizontal ? this.at(along, lateral) : this.at(lateral, along);
  }

  /** All integer anchors overlapped immediately after moving in this direction must fit. */
  fits(x: number, y: number, stepX: number, stepY: number): boolean {
    const left = Math.floor(x);
    const right = Math.ceil(x);
    const top = Math.floor(y);
    const bottom = Math.ceil(y);
    const minX = left === right && stepX < 0 ? left - 1 : left;
    const maxX = left === right && stepX > 0 ? right + 1 : right;
    const minY = top === bottom && stepY < 0 ? top - 1 : top;
    const maxY = top === bottom && stepY > 0 ? bottom + 1 : bottom;
    return !!(this.at(minX, minY) && this.at(maxX, minY)
      && this.at(minX, maxY) && this.at(maxX, maxY));
  }

  blockerKey(x: number, y: number, stepX: number, stepY: number): string {
    const anchorX = stepX < 0 ? Math.ceil(x) - 1 : stepX > 0 ? Math.floor(x) + 1 : Math.floor(x);
    const anchorY = stepY < 0 ? Math.ceil(y) - 1 : stepY > 0 ? Math.floor(y) + 1 : Math.floor(y);
    const endX = stepX ? anchorX : Math.ceil(x);
    const endY = stepY ? anchorY : Math.ceil(y);
    if (this.obstacles) {
      const { grid, gift, gifts } = this.obstacles;
      for (let ay = anchorY; ay <= endY; ay++) {
        for (let ax = anchorX; ax <= endX; ax++) {
          if (this.at(ax, ay)) continue;
          const key = obstacleAt(grid, gift, gifts, ax, ay, stepX !== 0);
          if (key !== undefined) return key;
        }
      }
    }
    return stepX ? `face:x:${stepX}:${anchorX}` : `face:y:${stepY}:${anchorY}`;
  }
}

function obstacleAt(grid: readonly string[], gift: GiftDef, gifts: readonly GiftState[],
  anchorX: number, anchorY: number, horizontal: boolean): string | undefined {
  for (let y = 0; y < gift.h; y++) {
    for (let x = 0; x < gift.w; x++) {
      if (gift.cells && !gift.cells.some(cell => cell.x === x && cell.y === y)) continue;
      const col = anchorX + x;
      const row = anchorY + y;
      if (grid[row]?.[col] !== ".") {
        let start = horizontal ? row : col;
        while (start > 0 && (horizontal ? grid[start - 1]?.[col] : grid[row]?.[start - 1]) !== ".") start--;
        return horizontal ? `wall:x:${col}:${start}` : `wall:y:${row}:${start}`;
      }
      for (const other of gifts) {
        const ox = col - other.x;
        const oy = row - other.y;
        if (other.id === gift.id || other.delivered || ox < 0 || oy < 0 || ox >= other.w || oy >= other.h) continue;
        if (!other.cells || other.cells.some(cell => cell.x === ox && cell.y === oy)) return `gift:${other.id}`;
      }
    }
  }
}
