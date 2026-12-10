import { Axis, type GiftDef } from "../shared/types";

const ARROW_HALF_WIDTH = 9;
export const TIP_INSET = 2.75;
export const SKETCH_CELL = 56;

export type Footprint = Pick<GiftDef, "axis" | "w" | "h" | "cells">;

export function axisArrowAnchors(gift: Footprint, cell: number) {
  if (gift.axis !== Axis.Horizontal && gift.axis !== Axis.Vertical) return [];

  const horizontal = gift.axis === Axis.Horizontal;
  const length = horizontal ? gift.w : gift.h;
  const span = horizontal ? gift.h : gift.w;
  const center = span * cell / 2;
  const halfWidth = ARROW_HALF_WIDTH * cell / SKETCH_CELL;

  return [0, 1].map(edge => {
    let along = center;
    if (gift.cells) {
      const lanes = gift.cells.filter(({ x, y }) => (horizontal ? x : y) === edge * (length - 1))
        .map(({ x, y }) => horizontal ? y : x);
      // Keep both wings inside the gift when the midpoint straddles a notch.
      if (!lanes.includes(Math.floor((center - halfWidth) / cell)) ||
          !lanes.includes(Math.floor((center + halfWidth) / cell))) {
        let nearest = Infinity;
        for (const lane of lanes) {
          const candidate = Math.max(lane * cell + halfWidth, Math.min((lane + 1) * cell - halfWidth, center));
          if (Math.abs(candidate - center) >= nearest) continue;
          along = candidate;
          nearest = Math.abs(candidate - center);
        }
      }
    }
    const inset = TIP_INSET * cell / SKETCH_CELL;
    const tip = edge === 0 ? inset : length * cell - inset;
    return horizontal ? { x: tip, y: along, angle: edge === 0 ? Math.PI : 0 }
      : { x: along, y: tip, angle: edge === 0 ? -Math.PI / 2 : Math.PI / 2 };
  });
}
