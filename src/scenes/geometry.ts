import { Side, type ExitDef } from "../shared/types";
import economy from "../meta/economy.json";

export const WIDTH = 390;
export const HEIGHT = 844;
export const LAST_LEVEL = economy.campaign.lastLevel;
export const TIME_COST = economy.time.cost;
export const TIME_GRANT = economy.time.seconds;

export const outward = [
  { x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 },
];

export function boardWidth(grid: string[]): number {
  return grid.reduce((width, row) => Math.max(width, row.length), 0);
}

/** Coordinate of the first face's board cell along the axis of travel. */
export function exitFace(grid: string[], exit: ExitDef): number | undefined {
  const vertical = exit.side === Side.Top || exit.side === Side.Bottom;
  const columns = boardWidth(grid);
  const span = vertical ? grid.length : columns;
  const laneCount = vertical ? columns : grid.length;
  if (!Number.isInteger(exit.offset) || !Number.isInteger(exit.width)
    || exit.offset < 0 || exit.width < 1 || exit.offset + exit.width > laneCount) return undefined;
  const step = exit.side === Side.Top || exit.side === Side.Left ? 1 : -1;
  const start = step === 1 ? 0 : span - 1;
  let face: number | undefined;
  for (let lane = exit.offset; lane < exit.offset + exit.width; lane++) {
    let found = false;
    for (let depth = start; depth >= 0 && depth < span; depth += step) {
      const tile = vertical ? grid[depth]?.[lane] : grid[lane]?.[depth];
      if (tile === undefined || tile === " ") continue;
      if (tile !== "." || (face !== undefined && face !== depth)) return undefined;
      face = depth;
      found = true;
      break;
    }
    if (!found) return undefined;
  }
  return face;
}
