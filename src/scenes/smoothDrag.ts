import type { ReachablePlacement } from "../core/board";
import { Axis, Side, type ExitDef } from "../shared/types";
import { DragRange } from "./dragRange";

const EXIT_MARGIN = 0.6;
const LATERAL_TOLERANCE = 0.5;

interface ExitLane {
  exit: ExitDef;
  horizontal: boolean;
  sign: number;
  face: number;
  min: number;
  max: number;
  lateralMin: number;
  lateralMax: number;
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
        // The exit can forgive a slight overhang where the footprint clears
        // the board beside the opening. A wall there still blocks movement.
        const lateralMin = min - (this.range.along(horizontal, face, min - 1) ? LATERAL_TOLERANCE : 0);
        const lateralMax = max + (this.range.along(horizontal, face, max + 1) ? LATERAL_TOLERANCE : 0);
        this.exits.push({ exit, horizontal, sign, face, min, max, lateralMin, lateralMax });
      }
    }
  }

  /** Returns true when this pointer sample moves outward past the delivery margin. */
  aim(x: number, y: number): boolean {
    if (this.axis === Axis.Vertical) x = this.start.x;
    if (this.axis === Axis.Horizontal) y = this.start.y;
    const dx = x - this.aimedX;
    const dy = y - this.aimedY;
    if (dx === 0 && dy === 0) return false;
    this.aimedX = x;
    this.aimedY = y;
    const lane = this.outside;
    if (lane && ((lane.horizontal ? x : y) - lane.face) * lane.sign > 0
      && this.isAligned(lane, lane.horizontal ? y : x)) {
      this.x = lane.horizontal ? x : Math.max(lane.lateralMin, Math.min(lane.lateralMax, x));
      this.y = lane.horizontal ? Math.max(lane.lateralMin, Math.min(lane.lateralMax, y)) : y;
    } else {
      // Move back to the edge before sweeping on the board, whichever way the exit faces.
      if (lane?.horizontal) this.x = lane.face;
      if (lane && !lane.horizontal) this.y = lane.face;
      this.outside = undefined;
      this.x = this.sweep(this.x, x, this.y, true);
      this.y = this.sweep(this.y, y, this.x, false);
      this.enterExit(x, y);
    }
    this.blocked = this.x !== x || this.y !== y;
    const crossing = this.outside;
    return crossing !== undefined && (crossing.horizontal ? dx : dy) * crossing.sign > 0
      && this.exit !== undefined;
  }

  get exit(): ExitDef | undefined {
    const lane = this.outside;
    if (!lane) return;
    const position = lane.horizontal ? this.x : this.y;
    const lateral = lane.horizontal ? this.aimedY : this.aimedX;
    if (lane.sign * position >= lane.sign * lane.face + EXIT_MARGIN && this.isAligned(lane, lateral)) {
      return lane.exit;
    }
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
    const anchor = this.range.along(horizontal, face, lateral);
    return anchor?.exits.some(exit => exit.id === id) ?? false;
  }

  private sweep(from: number, to: number, fixed: number, horizontal: boolean): number {
    if (from === to) return from;
    const sign = to > from ? 1 : -1;
    const low = Math.floor(fixed);
    const high = Math.ceil(fixed);
    let next = sign > 0 ? Math.floor(from) + 1 : Math.ceil(from) - 1;
    // At a fractional offset the cells touched by each footprint cell are exactly
    // the union of that cell at the surrounding integer anchors. Both ends of
    // each crossed interval must fit, including on both sides of a fractional lane.
    for (;;) {
      const a = this.range.along(horizontal, next, low);
      const b = this.range.along(horizontal, next, high);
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
      const aimedLateral = lane.horizontal ? y : x;
      const currentLateral = lane.horizontal ? this.y : this.x;
      if (!this.isAligned(lane, aimedLateral) || !this.isAligned(lane, currentLateral)) continue;
      this.outside = lane;
      if (lane.horizontal) this.x = target;
      else this.y = target;
      return;
    }
  }

  private isAligned(lane: ExitLane, lateral: number): boolean {
    return lateral > lane.min - LATERAL_TOLERANCE && lateral < lane.max + LATERAL_TOLERANCE;
  }
}
