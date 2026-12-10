import type Phaser from "phaser";
import { Side, type ExitDef } from "../shared/types";
import { exitFace, outward } from "./geometry";
import type { LevelBackground } from "./levelBackground";
import { BOARD_THEMES } from "./boardTheme";

export const FRAME_TEXTURE_PADDING = 24;
const MOUTH_GLOW_DEPTH = 16;

/** Half-open intervals along the rim, in board cells. Edge is the actual mouth plane. */
export function frameGaps(grid: string[], exits: ExitDef[]) {
  return exits.flatMap(exit => {
    const face = exitFace(grid, exit);
    if (face === undefined) return [];
    const direction = outward[exit.side];
    const edge = face + (direction.x + direction.y > 0 ? 1 : 0);
    return [{ exit, face, edge, start: exit.offset, end: exit.offset + exit.width }];
  });
}

export function frameSegments(gaps: ReturnType<typeof frameGaps>, cell: number) {
  const cuts = gaps.map(({ exit, edge, start, end }) => {
    const outside = edge * cell - (exit.side === Side.Top || exit.side === Side.Left ? FRAME_TEXTURE_PADDING : 0);
    const horizontal = exit.side === Side.Top || exit.side === Side.Bottom;
    return { id: exit.id, x: horizontal ? start * cell : outside, y: horizontal ? outside : start * cell,
      right: horizontal ? end * cell : outside + FRAME_TEXTURE_PADDING,
      bottom: horizontal ? outside + FRAME_TEXTURE_PADDING : end * cell };
  });
  // A recessed corner can belong to two mouths. Restore their shared pixels only after both close.
  const edges = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);
  const rows = edges(cuts.flatMap(({ y, bottom }) => [y, bottom]));
  return rows.slice(1).flatMap((bottom, row) => {
    const y = rows[row];
    const strip = cuts.filter(cut => cut.y <= y && bottom <= cut.bottom);
    const columns = edges(strip.flatMap(({ x, right }) => [x, right]));
    return columns.slice(1).flatMap((right, column) => {
      const x = columns[column];
      const exitIds = strip.filter(cut => cut.x <= x && right <= cut.right).map(cut => cut.id);
      return exitIds.length ? [{ x, y, width: right - x, height: bottom - y, exitIds }] : [];
    });
  });
}

export function paintBoardFrame(ctx: CanvasRenderingContext2D, grid: string[],
                                cell: number, density: number, variant: LevelBackground): void {
  const [shadow, frame, highlight, lip] = BOARD_THEMES[variant].rim;
  // Build each layer as one path so adjoining cells have no internal seams.
  for (const [padding, fill] of [[12, lip], [8, frame], [3, highlight]] as const) {
    ctx.save();
    ctx.fillStyle = fill;
    if (padding === 12) {
      ctx.shadowColor = shadow;
      ctx.shadowBlur = 6 * density;
      ctx.shadowOffsetY = 4 * density;
    }
    ctx.beginPath();
    grid.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] !== " ") {
          ctx.roundRect(x * cell - padding, y * cell - padding, cell + 2 * padding, cell + 2 * padding, padding);
        }
      }
    });
    ctx.fill();
    ctx.restore();
  }
}

// Art is authored facing up, like the belts. Bake colour into it for Canvas as well as WebGL.
export function entranceTextures(scene: Phaser.Scene, width: number, color: string, density: number, variant: LevelBackground) {
  const mouth = `board-mouth-${variant}-${width}-${color}-${density}`;
  if (!scene.textures.exists(mouth)) {
    const texture = scene.textures.createCanvas(mouth, width * density, 32 * density)!;
    const ctx = texture.context;
    ctx.scale(density, density);
    ctx.save();
    ctx.translate(width / 2, 16);
    ctx.scale(width / 2, 16);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    glow.addColorStop(0, color);
    glow.addColorStop(1, `${color}00`);
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = glow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    for (const x of [0, width - 6]) {
      ctx.fillStyle = "#292232";
      ctx.fillRect(x, 7, 6, 18);
      ctx.fillStyle = color;
      ctx.fillRect(x + 1, 7, 4, 18);
      ctx.fillStyle = BOARD_THEMES[variant].entranceHighlight;
      ctx.fillRect(x + 1, 7, 4, 2);
    }
    texture.refresh();
  }

  const glow = `board-mouth-glow-${width}-${color}-${density}`;
  if (!scene.textures.exists(glow)) {
    const texture = scene.textures.createCanvas(glow, width * density, MOUTH_GLOW_DEPTH * density)!;
    const ctx = texture.context;
    ctx.scale(density, density);
    const light = ctx.createLinearGradient(0, 0, 0, MOUTH_GLOW_DEPTH);
    light.addColorStop(0, `${color}00`);
    light.addColorStop(0.4, color);
    light.addColorStop(0.6, color);
    light.addColorStop(1, `${color}00`);
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, width, MOUTH_GLOW_DEPTH);
    texture.refresh();
  }

  const chevrons = `board-chevrons-${color}-${density}`;
  if (!scene.textures.exists(chevrons)) {
    const texture = scene.textures.createCanvas(chevrons, 24 * density, 36 * density)!;
    const ctx = texture.context;
    ctx.scale(density, density);
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    for (const y of [8, 18, 28]) {
      ctx.moveTo(6, y + 3);
      ctx.lineTo(12, y - 2);
      ctx.lineTo(18, y + 3);
    }
    ctx.strokeStyle = "#fff4d9";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.stroke();
    texture.refresh();
  }
  return { mouth, glow, chevrons };
}
