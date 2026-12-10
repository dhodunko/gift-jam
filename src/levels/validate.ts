import { Axis, COLOR_SYMBOL, Side } from "../shared/types";
import type { ExitDef, GiftDef, LevelData } from "../shared/types";

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value > 0;
}

function isColor(color: number): boolean {
  return Number.isInteger(color) && Boolean(COLOR_SYMBOL[color]);
}

function occupiedCells({ x, y, w, h, cells }: GiftDef): { x: number; y: number }[] {
  if (cells) return cells.map(cell => ({ x: x + cell.x, y: y + cell.y }));
  const occupied = [];
  for (let row = y; row < y + h; row++) {
    for (let col = x; col < x + w; col++) occupied.push({ x: col, y: row });
  }
  return occupied;
}

function validateGift(grid: string[], gift: GiftDef, errors: string[]): boolean {
  const { id, x, y, w, h, color, axis } = gift;
  if (!isColor(color)) errors.push(`Gift ${id} has an invalid colour`);
  if (axis !== undefined && axis !== Axis.Any && axis !== Axis.Horizontal && axis !== Axis.Vertical) {
    errors.push(`Gift ${id} has an invalid axis`);
  }
  if (!Number.isInteger(x) || !Number.isInteger(y) || !isPositiveInteger(w) || !isPositiveInteger(h) ||
      x < 0 || y < 0 || x + w > grid[0].length || y + h > grid.length) {
    errors.push(`Gift ${id} has an invalid footprint`);
    return false;
  }
  const cells = occupiedCells(gift);
  if (gift.cells && (new Set(cells.map(cell => `${cell.x},${cell.y}`)).size !== cells.length ||
      cells.some(cell => !Number.isInteger(cell.x) || !Number.isInteger(cell.y) ||
        cell.x < x || cell.x >= x + w || cell.y < y || cell.y >= y + h) ||
      !cells.some(cell => cell.x === x) || !cells.some(cell => cell.x === x + w - 1) ||
      !cells.some(cell => cell.y === y) || !cells.some(cell => cell.y === y + h - 1))) {
    errors.push(`Gift ${id} has an invalid footprint`);
    return false;
  }
  for (const cell of cells) {
    if (grid[cell.y][cell.x] !== ".") {
      errors.push(`Gift ${id} overlaps terrain at (${cell.x}, ${cell.y})`);
      return false;
    }
  }
  return true;
}

function validateExit(grid: string[], exit: ExitDef, errors: string[]): void {
  const { id, side, offset, width, color } = exit;
  if (!isColor(color)) errors.push(`Exit ${id} has an invalid colour`);
  if (!Number.isInteger(side) || side < Side.Top || side > Side.Left) {
    errors.push(`Exit ${id} has an invalid side`);
    return;
  }

  const horizontal = side === Side.Left || side === Side.Right;
  const lanes = horizontal ? grid.length : grid[0].length;
  const depth = horizontal ? grid[0].length : grid.length;
  if (!Number.isInteger(width) || width < 1 || width > 3 ||
      !Number.isInteger(offset) || offset < 0 || offset + width > lanes) {
    errors.push(`Exit ${id} has an invalid span`);
    return;
  }

  const reversed = side === Side.Right || side === Side.Bottom;
  let line = -1;
  for (let lane = offset; lane < offset + width; lane++) {
    let face = -1;
    for (let step = 0; step < depth; step++) {
      const coordinate = reversed ? depth - 1 - step : step;
      const tile = horizontal ? grid[lane][coordinate] : grid[coordinate][lane];
      if (tile === " ") continue;
      if (tile === ".") face = coordinate;
      break;
    }
    if (face < 0 || (line >= 0 && line !== face)) {
      errors.push(`Exit ${id} must have one contiguous exposed face`);
      return;
    }
    line = face;
  }
}

export function validateLevel(level: LevelData): string[] {
  const errors: string[] = [];
  const { id, grid, gifts, exits, timeLimit } = level;
  if (!isPositiveInteger(id) || id > 30) errors.push("Expected a campaign id from 1 to 30");
  if (!Number.isInteger(timeLimit) || (id === 1 ? timeLimit !== 0 : timeLimit <= 0)) {
    errors.push("Expected an untimed tutorial and positive integer timers after it");
  }
  if (!grid[0]?.length || grid.some((row) => row.length !== grid[0].length || /[^.# ]/.test(row))) {
    errors.push("Expected equal-width board rows containing only '.', '#' and spaces");
    return errors;
  }
  if (!gifts.length || !exits.length) errors.push("Expected initial gifts and exits");

  const giftIds = new Set<number>();
  const occupied = new Set<number>();
  const deliverable = COLOR_SYMBOL.map(() => 0);
  const queued = (level.spawns ?? []).map(({ gift }) => gift);
  for (const gift of [...gifts, ...queued]) {
    if (!isPositiveInteger(gift.id) || giftIds.has(gift.id)) errors.push(`Invalid or duplicate gift id ${gift.id}`);
    giftIds.add(gift.id);
  }

  for (const gift of gifts) {
    if (!validateGift(grid, gift, errors)) continue;
    for (const { x, y } of occupiedCells(gift)) {
      const cell = y * grid[0].length + x;
      if (occupied.has(cell)) errors.push(`Gift ${gift.id} overlaps another gift at (${x}, ${y})`);
      occupied.add(cell);
    }
  }
  // Queued footprints may reuse initial and earlier queued cells as they are freed.
  for (const gift of queued) validateGift(grid, gift, errors);

  const exitIds = new Set<number>();
  for (const exit of exits) {
    if (!isPositiveInteger(exit.id) || exitIds.has(exit.id)) errors.push(`Invalid or duplicate exit id ${exit.id}`);
    exitIds.add(exit.id);
    validateExit(grid, exit, errors);
  }

  for (const gift of [...gifts, ...queued]) {
    const compatibleExit = exits.some((exit) => {
      const horizontal = exit.side === Side.Left || exit.side === Side.Right;
      return exit.color === gift.color && (horizontal
        ? gift.axis !== Axis.Vertical && gift.h <= exit.width
        : gift.axis !== Axis.Horizontal && gift.w <= exit.width);
    });
    if (compatibleExit && isColor(gift.color)) deliverable[gift.color]++;
    else if (!level.goals) errors.push(`Gift ${gift.id} has no compatible exit`);
  }

  const goalColors = new Set<number>();
  for (const { color, count } of level.goals ?? []) {
    if (!isColor(color) || goalColors.has(color) || !isPositiveInteger(count) || count > deliverable[color]) {
      errors.push(`Invalid or duplicate goal for colour ${color}`);
    }
    goalColors.add(color);
  }
  return errors;
}
