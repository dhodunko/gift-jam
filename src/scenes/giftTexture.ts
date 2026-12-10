import type Phaser from "phaser";
import type { Cell, GiftDef } from "../shared/types";
import { drawPattern } from "./giftPatterns";
import { palette } from "./presentation";

const DENSITY = 3;
export const GIFT_SCALE = 1 / DENSITY;

const distance = (a: Cell, b: Cell) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// The joined ribbon artwork fits an elbow, T or four-armed plus.
export function hasJoinedWrap(gift: GiftDef): boolean {
  const cells = gift.cells;
  if (!cells) return false;
  const elbow = cells.length === 3 && gift.w === 2 && gift.h === 2;
  if (elbow) return true;
  if (cells.length === 4) return cells.some(hub => cells.filter(cell => distance(hub, cell) === 1).length === 3);
  return cells.length === 5 && gift.w === 3 && gift.h === 3 &&
    cells.every(({ x, y }) => x === 1 || y === 1);
}

// Trace clockwise along exposed edges and inset the joined contour by the parcel margin.
export function giftOutline(cells: Cell[], size: number): Cell[] {
  const edges: { from: Cell; to: Cell }[] = [];
  for (const { x, y } of cells) {
    const corners = [{ x, y }, { x: x + 1, y }, { x: x + 1, y: y + 1 }, { x, y: y + 1 }];
    const neighbors = [{ x, y: y - 1 }, { x: x + 1, y }, { x, y: y + 1 }, { x: x - 1, y }];
    neighbors.forEach((neighbor, side) => {
      if (!cells.some(cell => cell.x === neighbor.x && cell.y === neighbor.y)) {
        edges.push({ from: corners[side], to: corners[(side + 1) % 4] });
      }
    });
  }
  const first = edges[0];
  let edge = first;
  const outline: Cell[] = [];
  do {
    const corner = edge.to;
    const next = edges.find(({ from }) => from.x === corner.x && from.y === corner.y)!;
    const dx = next.to.x - edge.from.x;
    const dy = next.to.y - edge.from.y;
    if (dx && dy) {
      const x = corner.x * size - 3 * dy - 3;
      const y = corner.y * size + 3 * dx - 3;
      outline.push(
        { x: x - 5 * (corner.x - edge.from.x), y: y - 5 * (corner.y - edge.from.y) },
        { x: x + 5 * (next.to.x - corner.x), y: y + 5 * (next.to.y - corner.y) },
      );
    }
    edge = next;
  } while (edge !== first);
  return outline;
}

export function giftTextureKey(gift: GiftDef, cell: number, accent: string, patternIndex: number): string {
  const footprint = gift.cells?.map(({ x, y }) => `${x},${y}`).sort().join("_") ?? "solid";
  return `workshop-parcel-${gift.color}-${patternIndex}-${gift.w}x${gift.h}-${cell}-${accent}-${footprint}`;
}

export function giftTexture(scene: Phaser.Scene, gift: GiftDef, cell: number, patternIndex: number): Phaser.Textures.Frame {
  const accent = palette(scene).giftColors[gift.color];
  const key = giftTextureKey(gift, cell, accent, patternIndex);
  if (scene.textures.exists(key)) return scene.textures.getFrame(key);
  const w = cell * gift.w - 6;
  const h = cell * gift.h - 6;
  const texture = scene.textures.createCanvas(key, w * DENSITY, h * DENSITY)!;
  const ctx = texture.context;
  ctx.scale(DENSITY, DENSITY);
  if (gift.cells && !hasJoinedWrap(gift)) {
    const tile = { ...gift, w: 1, h: 1, cells: undefined };
    for (const { x, y } of gift.cells) {
      ctx.save();
      ctx.translate(x * cell, y * cell);
      paintGift(ctx, tile, cell, accent, patternIndex, x * cell, y * cell);
      ctx.restore();
    }
  } else {
    paintGift(ctx, gift, cell, accent, patternIndex);
  }
  texture.refresh();
  return scene.textures.getFrame(key);
}

function paintGift(ctx: CanvasRenderingContext2D, gift: GiftDef, cell: number, accent: string,
                   patternIndex: number, offsetX = 0, offsetY = 0): void {
  const w = cell * gift.w - 6;
  const h = cell * gift.h - 6;
  const paper = ctx.createLinearGradient(0, 0, w * 0.35, h);
  paper.addColorStop(0, accent);
  paper.addColorStop(1, "#432938");
  const box = (x: number, y: number, width: number, height: number, radius: number, fill: string | CanvasGradient) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
  };
  let knotX = w * 0.25;
  let knotY = 13;
  if (gift.cells) {
    const outline = giftOutline(gift.cells, cell);
    const parcel = new Path2D();
    parcel.moveTo(outline[0].x, outline[0].y);
    for (const { x, y } of outline.slice(1)) parcel.lineTo(x, y);
    parcel.closePath();
    const degree = (a: Cell) => gift.cells!.filter(b => distance(a, b) === 1).length;
    const ordered = [...gift.cells].sort((a, b) => degree(b) - degree(a) || a.y - b.y || a.x - b.x);
    const [hub, ...arms] = ordered;
    const vertical = arms.filter(arm => arm.x === hub.x);
    const ends = arms.length < 3 ? arms : vertical.length === 2 ? vertical : arms.filter(arm => arm.y === hub.y);
    const center = (lane: number) => (lane + 0.5) * cell - 3;
    knotX = center(hub.x);
    knotY = center(hub.y);
    ctx.save();
    ctx.clip(parcel);
    ctx.fillStyle = "#673f36";
    ctx.fill(parcel);
    ctx.translate(0, -4);
    ctx.fillStyle = accent;
    ctx.fill(parcel);
    ctx.save();
    ctx.clip(parcel);
    drawPattern(ctx, patternIndex, accent, w, h);
    ctx.restore();
    ctx.strokeStyle = "#ffdfb4";
    ctx.lineWidth = 3;
    ctx.stroke(parcel);
    ctx.translate(0, 4);
    const ribbon = new Path2D();
    const tip = (arm: Cell) => ({
      x: center(arm.x) + (arm.x - hub.x) * cell / 2,
      y: center(arm.y) + (arm.y - hub.y) * cell / 2,
    });
    const start = tip(ends[0]);
    const finish = tip(ends[1]);
    ribbon.moveTo(start.x, start.y);
    ribbon.lineTo(knotX, knotY);
    ribbon.lineTo(finish.x, finish.y);
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#9c654c";
    ctx.lineWidth = 12;
    ctx.stroke(ribbon);
    ctx.strokeStyle = "#ffe4ad";
    ctx.lineWidth = 8;
    ctx.stroke(ribbon);
    ctx.restore();
  } else {
    box(0, 2, w, h - 2, 8, "#673f36");
    box(1, 0, w - 2, h - 4, 8, paper);
    ctx.strokeStyle = "#ffdfb4";
    ctx.lineWidth = 1;
    ctx.stroke();
    box(4, 3, w - 8, h - 12, 6, accent);
    ctx.save();
    ctx.clip();
    drawPattern(ctx, patternIndex, accent, w, h, offsetX, offsetY);
    ctx.restore();
    const ribbon = ctx.createLinearGradient(knotX - 4, 0, knotX + 4, 0);
    ribbon.addColorStop(0, "#d89067");
    ribbon.addColorStop(0.45, "#ffedbb");
    ribbon.addColorStop(1, "#e6ac78");
    ctx.fillStyle = ribbon;
    ctx.fillRect(knotX - 4, 1, 8, h - 6);
    box(1, knotY - 3, w - 2, 6, 1, "#f6d49f");
  }
  ctx.save();
  ctx.translate(knotX, knotY);
  const bow = new Path2D("M0 0C-20 2 -15 -17 -6 -9L0 -2C5 -15 19 -13 13 -4Q9 1 0 0Z");
  ctx.fillStyle = "#fff0c7";
  ctx.strokeStyle = "#99603e";
  ctx.lineWidth = 1.6;
  ctx.fill(bow);
  ctx.stroke(bow);
  box(-3, -4, 6, 6, 2, "#e9ae64");
  ctx.restore();
}
