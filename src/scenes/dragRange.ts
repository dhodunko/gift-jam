import type { ReachablePlacement } from "../core/board";

/** Indexed Core placements for one pickup. Missing anchors are outside the reachable region. */
export class DragRange {
  private readonly columns: number;
  private readonly anchors: (ReachablePlacement | undefined)[];

  constructor(readonly placements: readonly ReachablePlacement[]) {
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
}
