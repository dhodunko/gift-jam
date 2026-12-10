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
}
