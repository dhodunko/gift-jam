import type { GiftColor, LevelData } from "../shared/types";

const LIGHTNESS_DELTA = 15;
const STROKE_WIDTH = 2.5;

// Space out the opaque strokes for the half-scale board.
export const GIFT_PATTERNS = [
  { kind: "stripes", xPeriod: 24, yPeriod: 24, stroke: STROKE_WIDTH },
  { kind: "dots", xPeriod: 12, yPeriod: 12, radius: 2.45 },
  { kind: "diamonds", xPeriod: 12, yPeriod: 12, halfWidth: 3.3, halfHeight: 4 },
  { kind: "waves", xPeriod: 16, yPeriod: 20, stroke: STROKE_WIDTH, rise: 4 },
  { kind: "zigzags", xPeriod: 16, yPeriod: 20, stroke: STROKE_WIDTH, rise: 5 },
] as const;

// Cycle through the motifs within each colour in stable gift ID order.
export function giftPatternIndices(level: Pick<LevelData, "id" | "gifts">): ReadonlyMap<number, number> {
  const indices = new Map<number, number>();
  const nextByColor = new Map<GiftColor, number>();
  for (const gift of [...level.gifts].sort((a, b) => a.id - b.id)) {
    const index = nextByColor.get(gift.color) ?? (level.id + gift.id) % GIFT_PATTERNS.length;
    indices.set(gift.id, index);
    nextByColor.set(gift.color, (index + 1) % GIFT_PATTERNS.length);
  }
  return indices;
}

export function patternInk(hex: string): string {
  const rgb = Number.parseInt(hex.slice(1), 16);
  const r = (rgb >> 16) / 255;
  const g = ((rgb >> 8) & 255) / 255;
  const b = (rgb & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const spread = max - min;
  const lightness = (max + min) / 2;
  const saturation = spread ? spread / (1 - Math.abs(2 * lightness - 1)) : 0;
  let hue = 0;
  if (spread) {
    if (max === r) hue = ((g - b) / spread + 6) % 6;
    else if (max === g) hue = (b - r) / spread + 2;
    else hue = (r - g) / spread + 4;
  }
  return `hsl(${hue * 60}, ${saturation * 100}%, ${Math.max(0, lightness * 100 - LIGHTNESS_DELTA)}%)`;
}

// Include parts of neighbouring repeats at clip edges while preserving a shared origin.
export function patternRepeat(offset: number, length: number, period: number) {
  return { start: (Math.floor(offset / period) - 1) * period, end: offset + length + period };
}

export function drawPattern(ctx: CanvasRenderingContext2D, patternIndex: number, paper: string,
                            width: number, height: number, offsetX = 0, offsetY = 0): void {
  const motif = GIFT_PATTERNS[patternIndex];
  const path = new Path2D();
  const rows = patternRepeat(offsetY, height, motif.yPeriod);
  if (motif.kind === "stripes") {
    const diagonals = patternRepeat(offsetX + offsetY, width + height, motif.xPeriod);
    for (let sum = diagonals.start + 12; sum <= diagonals.end; sum += motif.xPeriod) {
      path.moveTo(sum - rows.start, rows.start);
      path.lineTo(sum - rows.end, rows.end);
    }
  } else {
    const columns = patternRepeat(offsetX, width, motif.xPeriod);
    for (let y = rows.start; y <= rows.end; y += motif.yPeriod) {
      if (motif.kind === "waves") path.moveTo(columns.start, y + 6);
      if (motif.kind === "zigzags") path.moveTo(columns.start, y + 6 + motif.rise / 2);
      for (let x = columns.start; x <= columns.end; x += motif.xPeriod) {
        switch (motif.kind) {
          case "dots":
            path.moveTo(x + 5 + motif.radius, y + 5);
            path.arc(x + 5, y + 5, motif.radius, 0, Math.PI * 2);
            break;
          case "diamonds": {
            const cx = x + 6;
            const cy = y + 6;
            path.moveTo(cx, cy - motif.halfHeight);
            path.lineTo(cx + motif.halfWidth, cy);
            path.lineTo(cx, cy + motif.halfHeight);
            path.lineTo(cx - motif.halfWidth, cy);
            path.closePath();
            break;
          }
          case "waves":
            path.quadraticCurveTo(x + 4, y + 6 - motif.rise, x + 8, y + 6);
            path.quadraticCurveTo(x + 12, y + 6 + motif.rise, x + 16, y + 6);
            break;
          case "zigzags":
            path.lineTo(x + 8, y + 6 - motif.rise / 2);
            path.lineTo(x + 16, y + 6 + motif.rise / 2);
            break;
        }
      }
    }
  }
  ctx.save();
  ctx.translate(-offsetX, -offsetY);
  const ink = patternInk(paper);
  if ("stroke" in motif) {
    ctx.lineJoin = "round";
    ctx.lineWidth = motif.stroke;
    ctx.strokeStyle = ink;
    ctx.stroke(path);
  } else {
    ctx.fillStyle = ink;
    ctx.fill(path);
  }
  ctx.restore();
}
