import type Phaser from "phaser";
import { Axis, type Cell, type GiftDef } from "../shared/types";
import { palette } from "./presentation";

const DENSITY = 3;
export const GIFT_SCALE = 1 / DENSITY;

export const PARCEL_ATLAS = "workshop-parcels-v2";

function drawPattern(_ctx: CanvasRenderingContext2D, _color: string, _w: number, _h: number): void {
  // Reserved for the approved gift patterns.
}

// The joined ribbon artwork fits an elbow or a four-armed plus.
export function hasJoinedWrap(gift: GiftDef): boolean {
  const cells = gift.cells;
  if (!cells) return false;
  const elbow = cells.length === 3 && gift.w === 2 && gift.h === 2;
  if (elbow) return true;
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

function parcelFrame(gift: GiftDef): string {
  return `parcel-${gift.color}-${gift.w}x${gift.h}-${gift.axis ?? Axis.Any}`;
}

export function giftTexture(scene: Phaser.Scene, gift: GiftDef, cell: number): Phaser.Textures.Frame {
  const frame = parcelFrame(gift);
  if (!gift.cells && scene.textures.exists(PARCEL_ATLAS) && scene.textures.get(PARCEL_ATLAS).has(frame)) {
    return scene.textures.getFrame(PARCEL_ATLAS, frame);
  }
  const footprint = gift.cells?.map(({ x, y }) => `${x},${y}`).sort().join("_") ?? "solid";
  const key = `${PARCEL_ATLAS}-${frame}-${cell}-${footprint}`;
  if (scene.textures.exists(key)) return scene.textures.getFrame(key);
  const w = cell * gift.w - 6;
  const h = cell * gift.h - 6;
  const texture = scene.textures.createCanvas(key, w * DENSITY, h * DENSITY)!;
  const ctx = texture.context;
  ctx.scale(DENSITY, DENSITY);
  if (gift.cells && !hasJoinedWrap(gift)) {
    const tile = giftTexture(scene, { ...gift, w: 1, h: 1, cells: undefined }, cell);
    for (const { x, y } of gift.cells) {
      ctx.drawImage(tile.source.image as CanvasImageSource, tile.cutX, tile.cutY,
        tile.cutWidth, tile.cutHeight, x * cell, y * cell, cell - 6, cell - 6);
    }
    texture.refresh();
    return scene.textures.getFrame(key);
  }
  const accent = palette(scene).giftColors[gift.color];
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
  let lockX = w - 12;
  let lockY = 14;
  if (gift.cells) {
    const outline = giftOutline(gift.cells, cell);
    const parcel = new Path2D();
    parcel.moveTo(outline[0].x, outline[0].y);
    for (const { x, y } of outline.slice(1)) parcel.lineTo(x, y);
    parcel.closePath();
    const distance = (a: Cell, b: Cell) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    const degree = (a: Cell) => gift.cells!.filter(b => distance(a, b) === 1).length;
    const ordered = [...gift.cells].sort((a, b) => degree(b) - degree(a) || a.y - b.y || a.x - b.x);
    const [hub, ...arms] = ordered;
    const ends = arms.length === 4 ? arms.filter(arm => arm.x === hub.x) : arms.slice(0, 2);
    const center = (lane: number) => (lane + 0.5) * cell - 3;
    knotX = center(hub.x);
    knotY = center(hub.y);
    lockX = center(arms[arms.length - 1].x) + cell * 0.28;
    lockY = center(arms[arms.length - 1].y) - cell * 0.24;
    ctx.save();
    ctx.clip(parcel);
    ctx.fillStyle = "#673f36";
    ctx.fill(parcel);
    ctx.translate(0, -4);
    ctx.fillStyle = paper;
    ctx.fill(parcel);
    drawPattern(ctx, accent, w, h);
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
    drawPattern(ctx, accent, w, h);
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

  if (gift.axis === Axis.Horizontal || gift.axis === Axis.Vertical) {
    box(lockX - 10, lockY - 13, 20, 16, 5, "#493039");
    ctx.fillStyle = "#fff5dc";
    ctx.font = "bold 16px Arial";
    ctx.textAlign = "center";
    ctx.fillText(gift.axis === Axis.Horizontal ? "↔" : "↕", lockX, lockY);
  }
  texture.refresh();
  return scene.textures.getFrame(key);
}
