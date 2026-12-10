import type { ReachablePlacement } from "../core/board";
import type { ExitDef } from "../shared/types";
import { outward } from "./geometry";

export const EXIT_THRESHOLD = 0.4;

/** One drag's reachable anchors and reusable pathfinding buffers. */
export class DragPath {
  readonly placements: ReachablePlacement[];
  private readonly neighbours: Int32Array;
  private readonly parents: Int32Array;
  private readonly queue: Int32Array;
  target = 0;
  exit?: ExitDef;
  overshoot = 0;
  blocked = false;

  constructor(placements: ReachablePlacement[]) {
    this.placements = placements;
    this.parents = new Int32Array(placements.length);
    this.queue = new Int32Array(placements.length);
    this.neighbours = new Int32Array(placements.length * outward.length);
    for (let index = 0; index < placements.length; index++) {
      const anchor = placements[index];
      for (let side = 0; side < outward.length; side++) {
        const { x, y } = outward[side];
        this.neighbours[index * outward.length + side] = placements.findIndex(
          cell => cell.x === anchor.x + x && cell.y === anchor.y + y,
        );
      }
    }
    this.setRoute(0);
  }

  aim(x: number, y: number, segmentEnd: number): void {
    let target = 0;
    let nearest = Infinity;
    let exit: ExitDef | undefined;
    let overshoot = 0;
    let exitDistance = Infinity;
    let exitTarget = 0;
    for (let i = 0; i < this.placements.length; i++) {
      const anchor = this.placements[i];
      const dx = x - anchor.x;
      const dy = y - anchor.y;
      const distance = dx * dx + dy * dy;
      if (distance < nearest || (distance === nearest && i === this.target)) {
        target = i;
        nearest = distance;
      }
      for (let j = 0; j < anchor.exits.length; j++) {
        const candidate = anchor.exits[j];
        const direction = outward[candidate.side];
        const depth = dx * direction.x + dy * direction.y;
        const lateral = Math.abs(dx * direction.y - dy * direction.x);
        if (depth <= EXIT_THRESHOLD || lateral >= 0.5 || distance >= exitDistance) continue;
        exit = candidate;
        overshoot = Math.min(depth, 0.8);
        exitDistance = distance;
        exitTarget = i;
      }
    }
    // An outlet farther away than a legal board anchor is across the board from the pointer.
    if (exitDistance <= nearest) target = exitTarget;
    else { exit = undefined; overshoot = 0; }
    this.exit = exit;
    this.overshoot = overshoot;
    this.blocked = !exit && nearest > 0.65 ** 2;
    if (target !== this.target) {
      this.target = target;
      this.setRoute(segmentEnd);
    }
  }

  next(anchor: number): number {
    return this.parents[anchor];
  }

  private setRoute(segmentEnd: number): void {
    this.parents.fill(-1);
    this.parents[this.target] = this.target;
    this.queue[0] = this.target;
    let tail = 1;
    for (let head = 0; head < tail; head++) {
      const anchor = this.queue[head];
      if (anchor === segmentEnd) break;
      for (let side = 0; side < outward.length; side++) {
        const neighbour = this.neighbours[anchor * outward.length + side];
        if (neighbour < 0 || this.parents[neighbour] !== -1) continue;
        this.parents[neighbour] = anchor;
        this.queue[tail++] = neighbour;
      }
    }
  }
}
