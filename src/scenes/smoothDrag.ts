import type { ReachablePlacement } from "../core/board";
import { Axis, Side, type ExitDef } from "../shared/types";
import { DragRange, type DragObstacles } from "./dragRange";

const EXIT_MARGIN = 0.6;
const LATERAL_TOLERANCE = 0.5;
const GRID_EPSILON = 1e-9;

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
  blockerKey?: string;
  private contactX = 0;
  private contactY = 0;
  private hitKey?: string;
  private readonly range: DragRange;
  private readonly exits: ExitLane[] = [];
  private outside?: ExitLane;
  private aimedX: number;
  private aimedY: number;
  private pointerX: number;
  private pointerY: number;
  private offsetX = 0;
  private offsetY = 0;
  private exitAimX: number;
  private exitAimY: number;

  constructor(placements: readonly ReachablePlacement[], private readonly axis = Axis.Any, obstacles?: DragObstacles) {
    this.range = new DragRange(placements, obstacles);
    this.start = placements[0];
    this.x = this.pointerX = this.aimedX = this.exitAimX = this.start.x;
    this.y = this.pointerY = this.aimedY = this.exitAimY = this.start.y;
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
    const dx = x - this.pointerX;
    const dy = y - this.pointerY;
    if (dx === 0 && dy === 0) return false;
    this.hitKey = undefined;
    this.pointerX = x;
    this.pointerY = y;
    x += this.offsetX;
    y += this.offsetY;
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
      const fromX = this.x;
      const fromY = this.y;
      // A sideways retreat from a conveyor rejoins the board along its mouth.
      if (lane?.horizontal && dx === 0) this.sweep(this.x, y);
      if (lane && !lane.horizontal && dy === 0) this.sweep(x, this.y);
      this.sweep(x, y);
      // Remember outward intent at this face for the conveyor's lateral alignment.
      if (dx || fromX !== this.x || lane) this.exitAimX = x;
      if (dy || fromY !== this.y || lane) this.exitAimY = y;
      this.outside = this.enterExit(x, y);
    }
    // Rebase clipped travel, including contact with a wall at a conveyor mouth.
    if (this.x !== x) this.offsetX = this.x - this.pointerX;
    if (this.y !== y) this.offsetY = this.y - this.pointerY;
    this.blocked = this.x !== this.aimedX || this.y !== this.aimedY;
    if (this.blocked) {
      this.contactX = Math.sign(this.aimedX - this.x);
      this.contactY = Math.sign(this.aimedY - this.y);
      this.blockerKey ??= this.hitKey ?? this.range.blockerKey(this.x, this.y, this.contactX, this.contactY);
    } else if (this.blockerKey !== undefined && (this.outside ||
        ((!this.contactX || this.range.fits(this.x, this.y, this.contactX, 0)) &&
         (!this.contactY || this.range.fits(this.x, this.y, 0, this.contactY))))) {
      this.blockerKey = undefined;
    }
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

  private sweep(targetX: number, targetY: number): void {
    const vx = targetX - this.x;
    const vy = targetY - this.y;
    const stepX = Math.sign(vx);
    const stepY = Math.sign(vy);
    let remaining = 1;
    let clippedX = false;
    let clippedY = false;
    while (remaining > 0) {
      let moveX = stepX !== 0 && this.range.fits(this.x, this.y, stepX, 0);
      let moveY = stepY !== 0 && this.range.fits(this.x, this.y, 0, stepY);
      const corner = moveX && moveY && !this.range.fits(this.x, this.y, stepX, stepY);
      if (corner) {
        // Both tangents fit at this corner, but their combination would overlap.
        moveX = Math.abs(vx) >= Math.abs(vy);
        moveY = !moveX;
      }
      clippedX ||= stepX !== 0 && !moveX;
      clippedY ||= stepY !== 0 && !moveY;
      if (this.blockerKey === undefined && this.hitKey === undefined && (clippedX || clippedY)) {
        const hitX = corner || clippedX ? stepX : 0;
        const hitY = corner || !hitX ? stepY : 0;
        this.hitKey = this.range.blockerKey(this.x, this.y, hitX, hitY);
      }
      if (!moveX && !moveY) return;

      const nextX = stepX > 0 ? Math.floor(this.x) + 1 : Math.ceil(this.x) - 1;
      const nextY = stepY > 0 ? Math.floor(this.y) + 1 : Math.ceil(this.y) - 1;
      const timeX = moveX ? (nextX - this.x) / vx : Infinity;
      const timeY = moveY ? (nextY - this.y) / vy : Infinity;
      const time = Math.min(timeX, timeY, remaining);
      // Recheck contact at the next grid line, keeping the other axis's velocity.
      if (moveX) this.x = advance(this.x, vx, time, timeX, nextX);
      if (moveY) this.y = advance(this.y, vy, time, timeY, nextY);
      remaining -= time;
    }
    if (!clippedX) this.x = targetX;
    if (!clippedY) this.y = targetY;
  }

  private enterExit(x: number, y: number): ExitLane | undefined {
    for (const lane of this.exits) {
      const along = lane.horizontal ? this.x : this.y;
      const target = lane.horizontal ? this.exitAimX : this.exitAimY;
      if (along !== lane.face || (target - along) * lane.sign <= 0) continue;
      const aimedLateral = lane.horizontal ? y : x;
      const currentLateral = lane.horizontal ? this.y : this.x;
      if (!this.isAligned(lane, aimedLateral) || !this.isAligned(lane, currentLateral)) continue;
      if (lane.horizontal) this.x = this.aimedX = target;
      else this.y = this.aimedY = target;
      return lane;
    }
  }

  private isAligned(lane: ExitLane, lateral: number): boolean {
    return lateral > lane.min - LATERAL_TOLERANCE && lateral < lane.max + LATERAL_TOLERANCE;
  }
}

function advance(position: number, velocity: number, time: number, boundaryTime: number, boundary: number): number {
  const next = position + velocity * time;
  return time === boundaryTime || Math.abs(next - boundary) < GRID_EPSILON ? boundary : next;
}
