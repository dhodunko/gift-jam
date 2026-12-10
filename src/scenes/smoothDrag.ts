import type { ReachablePlacement } from "../core/board";
import { Axis, Side, type ExitDef } from "../shared/types";
import { DragRange } from "./dragRange";

const EXIT_THRESHOLD = 0.4;
const EXIT_PREVIEW = 0.8;

interface ExitLane {
  exit: ExitDef;
  horizontal: boolean;
  sign: number;
  face: number;
  min: number;
  max: number;
}

/** Coordinates in cells, including fractional offsets. Allocate only at pickup. */
export class SmoothDrag {
  readonly start: ReachablePlacement;
  x: number;
  y: number;
  blocked = false;
  private readonly range: DragRange;
  private readonly exits: ExitLane[] = [];
  private outside?: ExitLane;
  private aimedX: number;
  private aimedY: number;

  constructor(placements: readonly ReachablePlacement[], private readonly axis = Axis.Any) {
    this.range = new DragRange(placements);
    this.start = placements[0];
    this.x = this.aimedX = this.start.x;
    this.y = this.aimedY = this.start.y;
    for (const anchor of placements) {
      for (const exit of anchor.exits) {
        const horizontal = exit.side === Side.Right || exit.side === Side.Left;
        const sign = exit.side === Side.Right || exit.side === Side.Bottom ? 1 : -1;
        const face = horizontal ? anchor.x : anchor.y;
        const min = horizontal ? anchor.y : anchor.x;
        if (this.hasExit(horizontal, face, min - 1, exit.id)) continue;
        let max = min;
        while (this.hasExit(horizontal, face, max + 1, exit.id)) max++;
        this.exits.push({ exit, horizontal, sign, face, min, max });
      }
    }
  }

  aim(x: number, y: number): void {
    if (this.axis === Axis.Vertical) x = this.start.x;
    if (this.axis === Axis.Horizontal) y = this.start.y;
    if (x === this.aimedX && y === this.aimedY) return;
    this.aimedX = x;
    this.aimedY = y;
    this.x = this.sweep(this.x, x, this.y, true);
    this.y = this.sweep(this.y, y, this.x, false);
    if (!this.outside) this.enterExit(x, y);
    this.blocked = !this.outside && (this.x !== x || this.y !== y);
  }

  get exit(): ExitDef | undefined {
    const lane = this.outside;
    if (!lane) return;
    const position = lane.horizontal ? this.x : this.y;
    if (lane.sign * position > lane.sign * lane.face + EXIT_THRESHOLD) return lane.exit;
  }

  snap(): ReachablePlacement {
    const lane = this.outside;
    const x = lane?.horizontal ? lane.face : this.x;
    const y = lane && !lane.horizontal ? lane.face : this.y;
    const rounded = this.range.at(Math.round(x), Math.round(y));
    if (rounded) return rounded;
    let closest = this.start;
    let distance = Infinity;
    for (const anchor of this.range.placements) {
      const candidate = (anchor.x - x) ** 2 + (anchor.y - y) ** 2;
      if (candidate >= distance) continue;
      closest = anchor;
      distance = candidate;
    }
    return closest;
  }

  private hasExit(horizontal: boolean, face: number, lateral: number, id: number): boolean {
    const anchor = horizontal ? this.range.at(face, lateral) : this.range.at(lateral, face);
    return anchor?.exits.some(exit => exit.id === id) ?? false;
  }

  private sweep(from: number, to: number, fixed: number, horizontal: boolean): number {
    if (from === to) return from;
    const lane = this.outside;
    if (lane) {
      if (horizontal !== lane.horizontal) return Math.max(lane.min, Math.min(lane.max, to));
      if ((to - lane.face) * lane.sign > 0) return this.preview(lane, to);
      this.outside = undefined;
      from = lane.face;
      if (from === to) return from;
    }
    const sign = to > from ? 1 : -1;
    const low = Math.floor(fixed);
    const high = Math.ceil(fixed);
    let next = sign > 0 ? Math.floor(from) + 1 : Math.ceil(from) - 1;
    // At a fractional offset the cells touched by each footprint cell are exactly
    // the union of that cell at the surrounding integer anchors. Both ends of
    // each crossed interval must fit, including on both sides of a fractional lane.
    for (;;) {
      const a = horizontal ? this.range.at(next, low) : this.range.at(low, next);
      const b = horizontal ? this.range.at(next, high) : this.range.at(high, next);
      if (!a || !b) break;
      if ((to - next) * sign <= 0) return to;
      from = next;
      next += sign;
    }
    return from;
  }

  private enterExit(x: number, y: number): void {
    for (const lane of this.exits) {
      const along = lane.horizontal ? this.x : this.y;
      const target = lane.horizontal ? x : y;
      if (along !== lane.face || (target - along) * lane.sign <= 0) continue;
      const lateral = lane.horizontal ? y : x;
      const aligned = Math.max(lane.min, Math.min(lane.max, lateral));
      if (Math.abs(lateral - aligned) >= 0.5) continue;
      // Guide a near-centred finger into the opening only if the footprint can slide there.
      const current = lane.horizontal ? this.y : this.x;
      if (Math.abs(current - aligned) >= 0.5 ||
          this.sweep(current, aligned, along, !lane.horizontal) !== aligned) continue;
      this.outside = lane;
      const preview = this.preview(lane, target);
      this.x = lane.horizontal ? preview : aligned;
      this.y = lane.horizontal ? aligned : preview;
      return;
    }
  }

  private preview(lane: ExitLane, to: number): number {
    const limit = lane.face + lane.sign * EXIT_PREVIEW;
    return lane.sign > 0 ? Math.min(to, limit) : Math.max(to, limit);
  }
}
