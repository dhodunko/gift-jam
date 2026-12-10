import { backgroundForLevel, type LevelBackground } from "./levelBackground";
import { BOARD_THEMES, WORKSHOP_CELL_COLOR } from "./boardTheme";
import { forcedLevelBackground } from "../cheats";
import Phaser from "phaser";
import { audio } from "./audio/AudioBus";
import { Side, type Cell, type GiftColor, type GiftDef, type LevelData } from "../shared/types";
import { GIFT_SCALE, giftOutline, giftTexture, hasJoinedWrap } from "./giftTexture";
import { HEIGHT, WIDTH, boardWidth, outward } from "./geometry";
import { frameFor, palette, sprite } from "./presentation";
import { FRAME_TEXTURE_PADDING, entranceTextures, frameGaps, frameSegments, paintBoardFrame } from "./boardFrame";
import { receiverParcelLayout, MAX_RECEIVER_PARCELS } from "./receiverParcels";
import { AxisParcel, axisArrowTexture, type Parcel } from "./axisArrows";

export const CELL = 64;
export const CONVEYOR_FAREWELL_MS = 720;
const BELT_FADE_DELAY = 130;
const BELT_FADE_MS = 340;
const FRAME_CLOSE_MS = 160;
const MIN_GRAB = 46;
const RECEIVERS = ["sleigh-0", "sleigh-1", "sack-0", "sack-1"] as const;

interface Belt {
  image: Phaser.GameObjects.Image;
  plate?: Phaser.GameObjects.Rectangle;
  track?: Phaser.GameObjects.Container;
  mouth: Phaser.GameObjects.Image;
  mouthGlow: Phaser.GameObjects.Image;
  chevrons: Phaser.GameObjects.Image;
  entranceTween?: Phaser.Tweens.Tween;
  elf: Phaser.GameObjects.Image;
  receiver: Phaser.GameObjects.Container;
  parcels: Phaser.GameObjects.Image[];
  sleigh: boolean;
  color: GiftColor;
  side: Side;
}

function imageFrame(scene: Phaser.Scene, name: string): Phaser.Textures.Frame {
  const { key, frame } = frameFor(scene, name);
  return scene.textures.getFrame(key, frame);
}

function drawFrame(ctx: CanvasRenderingContext2D, frame: Phaser.Textures.Frame, x: number, y: number, w: number, h: number): void {
  ctx.drawImage(frame.source.image as CanvasImageSource, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, x, y, w, h);
}

function tintTile(frame: Phaser.Textures.Frame, sourceColor: string, targetColor: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = frame.cutWidth;
  canvas.height = frame.cutHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  drawFrame(ctx, frame, 0, 0, canvas.width, canvas.height);
  const source = Phaser.Display.Color.HexStringToColor(sourceColor);
  const target = Phaser.Display.Color.HexStringToColor(targetColor);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = pixels;
  // Shift the base colour and retain the grain, bevel shading and original alpha.
  for (let i = 0; i < data.length; i += 4) {
    data[i] = target.red + (data[i] - source.red) * 0.65;
    data[i + 1] = target.green + (data[i + 1] - source.green) * 0.65;
    data[i + 2] = target.blue + (data[i + 2] - source.blue) * 0.65;
  }
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

function beltTexture(scene: Phaser.Scene, color: GiftColor, width: number): string {
  const artWidth = Math.min(width, 2);
  const frame = imageFrame(scene, `belt-${color}-${artWidth}`);
  const density = Math.min(frame.cutHeight / CELL, Math.max(2, Math.ceil(scene.cameras.main.zoom)));
  const key = `${frame.texture.key}-dock-${color}-${width}-${density}`;
  if (scene.textures.exists(key)) return key;
  const w = width * CELL;
  const texture = scene.textures.createCanvas(key, w * density, CELL * density)!;
  const ctx = texture.context;
  ctx.scale(density, density);
  ctx.fillStyle = "#805035";
  ctx.beginPath();
  ctx.roundRect(0, 0, w, CELL, 5);
  ctx.fill();
  ctx.fillStyle = "#f5ce8b";
  ctx.fillRect(2, 2, w - 4, CELL - 4);
  // Repeat the outer roller strip on extra-wide docks.
  const extra = (width - artWidth) * CELL / 2;
  if (extra > 0) {
    const strip = frame.cutWidth / 4;
    const source = frame.source.image as CanvasImageSource;
    ctx.drawImage(source, frame.cutX, frame.cutY, strip, frame.cutHeight, 0, 0, extra, CELL);
    ctx.drawImage(source, frame.cutX + frame.cutWidth - strip, frame.cutY, strip, frame.cutHeight,
      w - extra, 0, extra, CELL);
  }
  drawFrame(ctx, frame, extra, 0, artWidth * CELL, CELL);
  ctx.lineCap = ctx.lineJoin = "round";
  for (const x of [13, w - 13]) {
    ctx.beginPath();
    ctx.moveTo(x - 4, 18);
    ctx.lineTo(x, 13);
    ctx.lineTo(x + 4, 18);
    ctx.strokeStyle = "#684035";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = "#fff3c8";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  texture.refresh();
  return key;
}

// Tables are much larger than the shared props. Keep recent and upcoming grids
// warm without retaining a canvas and GPU upload for every campaign layout.
const tableCache = new WeakMap<Phaser.Textures.TextureManager, Set<string>>();

function tableTexture(scene: Phaser.Scene, level: LevelData, variant: LevelBackground): string {
  const density = Math.ceil(scene.cameras.main.zoom);
  const { grid } = level;
  const { gaps, segments } = boardGeometry(level);
  const cuts = gaps.map(({ exit, edge, start, end }) => `${exit.side},${edge},${start},${end}`).sort().join("/");
  const key = `workshop-table-${variant}-${density}-${grid.join("/")}-${cuts}`;
  let recent = tableCache.get(scene.textures);
  if (!recent) tableCache.set(scene.textures, recent = new Set());
  recent.delete(key);
  recent.add(key);
  if (scene.textures.exists(key)) return key;
  if (recent.size > 3) {
    const oldest = recent.keys().next().value!;
    recent.delete(oldest);
    scene.textures.remove(oldest);
  }
  const padding = FRAME_TEXTURE_PADDING;
  const width = boardWidth(grid) * CELL + 2 * padding;
  const height = grid.length * CELL + 2 * padding;
  // Pack the original rim pixels below the table in the same cached texture.
  let x = 1, y = height + 1, rowHeight = 0;
  const patches = segments.map(segment => {
    if (x + segment.width >= width) {
      x = 1;
      y += rowHeight + 1;
      rowHeight = 0;
    }
    const patch = { segment, x, y };
    x += segment.width + 1;
    rowHeight = Math.max(rowHeight, segment.height);
    return patch;
  });
  const atlasHeight = patches.length ? y + rowHeight + 1 : height;
  const texture = scene.textures.createCanvas(key, width * density, atlasHeight * density)!;
  const tile = imageFrame(scene, "tile");
  const hole = imageFrame(scene, "hole");
  const theme = BOARD_THEMES[variant];
  const cellArt = tintTile(tile, tile.texture.key === "workshop" ? WORKSHOP_CELL_COLOR : palette(scene).board, theme.cell);
  const holeArt = variant === "warm" ? undefined
    : tintTile(hole, hole.texture.key === "workshop" ? BOARD_THEMES.warm.hole : "#101d25", theme.hole);
  const ctx = texture.context;
  ctx.scale(density, density);
  ctx.translate(padding, padding);
  paintBoardFrame(ctx, grid, CELL, density, variant);
  ctx.clearRect(-padding, height - padding, width, atlasHeight - height);
  texture.add("table", 0, 0, 0, width * density, height * density);
  patches.forEach(({ segment, x, y }, index) => {
    const { width, height } = segment;
    ctx.drawImage(texture.canvas, (segment.x + padding) * density, (segment.y + padding) * density,
      width * density, height * density, x - padding, y - padding, width, height);
    texture.add(`rim-${index}`, 0, x * density, y * density, width * density, height * density);
    ctx.clearRect(segment.x, segment.y, width, height);
  });
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === ".") {
        ctx.drawImage(cellArt, x * CELL, y * CELL, CELL, CELL);
      } else if (row[x] === "#") {
        if (holeArt) ctx.drawImage(holeArt, x * CELL, y * CELL, CELL, CELL);
        else drawFrame(ctx, hole, x * CELL, y * CELL, CELL, CELL);
      }
    }
  });
  texture.refresh();
  return key;
}

export function prepareTable(scene: Phaser.Scene, level: LevelData): void {
  tableTexture(scene, level, forcedLevelBackground() ?? backgroundForLevel(level.id));
}

const HIGHLIGHT_PADDING = 3;

function selectionTexture(scene: Phaser.Scene, gift: GiftDef, shadow: boolean): string {
  const density = Math.ceil(scene.cameras.main.zoom);
  const footprint = gift.cells?.map(({ x, y }) => `${x},${y}`).sort().join("_") ?? "solid";
  const key = `parcel-${shadow ? "shadow" : "outline"}-${density}-${gift.w}x${gift.h}-${footprint}`;
  if (scene.textures.exists(key)) return key;
  const art = new Phaser.GameObjects.Graphics(scene);
  art.scaleCanvas(density, density).translateCanvas(HIGHLIGHT_PADDING, HIGHLIGHT_PADDING);
  art.lineStyle(4, 0xffe7ad).fillStyle(0x3a2022, 0.48);
  if (gift.cells && hasJoinedWrap(gift)) {
    const outline = giftOutline(gift.cells, CELL);
    if (shadow) art.fillPoints(outline, true);
    else art.strokePoints(outline, true, true);
  } else if (gift.cells) {
    for (const { x, y } of gift.cells) {
      if (shadow) art.fillRoundedRect(x * CELL, y * CELL, CELL - 6, CELL - 6, 8);
      else art.strokeRoundedRect(x * CELL, y * CELL, CELL - 6, CELL - 6, 8);
    }
  } else if (shadow) art.fillRoundedRect(0, 0, gift.w * CELL - 6, gift.h * CELL - 6, 8);
  else art.strokeRoundedRect(0, 0, gift.w * CELL - 6, gift.h * CELL - 6, 8);
  // Joined artwork can extend farther than the rectangular parcel's inset.
  art.generateTexture(key, gift.w * CELL * density, gift.h * CELL * density);
  art.destroy();
  return key;
}

function prepareGift(scene: Phaser.Scene, gift: GiftDef): void {
  giftTexture(scene, gift, CELL);
  selectionTexture(scene, gift, false);
  selectionTexture(scene, gift, true);
}

export function prepareBoardTextures(scene: Phaser.Scene, level: LevelData): void {
  const variant = forcedLevelBackground() ?? backgroundForLevel(level.id);
  const density = Math.ceil(scene.cameras.main.zoom);
  const colors = palette(scene).giftColors;
  for (const { exit, mouthWidth } of boardGeometry(level).docks) {
    beltTexture(scene, exit.color, exit.width);
    entranceTextures(scene, mouthWidth, colors[exit.color], density, variant);
  }
  for (const gift of level.gifts) {
    prepareGift(scene, gift);
    axisArrowTexture(scene, gift, CELL);
  }
}

const geometryByLevel = new WeakMap<LevelData, ReturnType<typeof deriveBoardGeometry>>();

function boardGeometry(level: LevelData) {
  let geometry = geometryByLevel.get(level);
  if (!geometry) {
    geometry = deriveBoardGeometry(level);
    geometryByLevel.set(level, geometry);
  }
  return geometry;
}

function deriveBoardGeometry(level: LevelData) {
  const width = boardWidth(level.grid) * CELL;
  const sideCount = [Side.Left, Side.Right].filter(side => level.exits.some(exit => exit.side === side)).length;
  const compactSides = width / CELL * MIN_GRAB + sideCount * (MIN_GRAB + 4) >
    WIDTH - 32;
  const gaps = frameGaps(level.grid, level.exits);
  const docks = gaps.map(({ exit, face, edge, start, end }) => {
    const direction = outward[exit.side];
    const along = (start + end) / 2 * CELL;
    const across = (face + 0.5) * CELL;
    const depth = direction.x && compactSides ? CELL / 2 : CELL;
    const x = direction.x ? across + direction.x * (CELL + depth) / 2 : along;
    const y = direction.y ? across + direction.y * CELL : along;
    const rng = new Phaser.Math.RandomDataGenerator([`${level.id}:${exit.id}`]);
    const receiverFrame = RECEIVERS[rng.between(0, RECEIVERS.length - 1)];
    return { exit, direction, x, y, depth, receiverFrame, w: direction.x ? depth : exit.width * CELL,
      h: direction.y ? CELL : exit.width * CELL, mouthWidth: (end - start) * CELL, mouthX: direction.x ? edge * CELL : along,
      mouthY: direction.y ? edge * CELL : along };
  });
  return { compactSides, docks, gaps, segments: frameSegments(gaps, CELL) };
}

export class BoardView {
  readonly layer: Phaser.GameObjects.Container;
  readonly gifts = new Map<number, Parcel>();
  private readonly parcels: Parcel[] = [];
  readonly belts = new Map<number, Belt>();
  private readonly rimPatches: { image: Phaser.GameObjects.Image; exitIds: number[] }[];
  private readonly frameProgress = new Map<number, number>();
  private giftOutline: Phaser.GameObjects.Image;
  private giftShadow: Phaser.GameObjects.Image;
  private glow?: Phaser.FX.Glow;
  private selected?: Parcel;
  private arrowsPaused = false;
  private highlightedColor?: GiftColor;
  private readonly width: number;
  private readonly height: number;
  private readonly compactSides: boolean;
  private left = -FRAME_TEXTURE_PADDING;
  private right: number;
  private top = -FRAME_TEXTURE_PADDING;
  private bottom: number;

  constructor(private readonly scene: Phaser.Scene, level: LevelData, variant: LevelBackground,
              private readonly reduceMotion: boolean, private readonly stageBottom = HEIGHT - 114) {
    this.width = boardWidth(level.grid) * CELL;
    this.height = level.grid.length * CELL;
    this.right = this.width + FRAME_TEXTURE_PADDING;
    this.bottom = this.height + FRAME_TEXTURE_PADDING;
    this.layer = scene.add.container();
    const density = Math.ceil(scene.cameras.main.zoom);
    const table = tableTexture(scene, level, variant);
    this.layer.add(scene.add.image(-FRAME_TEXTURE_PADDING, -FRAME_TEXTURE_PADDING, table, "table").setOrigin(0).setScale(1 / density));
    const colors = palette(scene).giftColors;
    const { compactSides, docks, segments } = boardGeometry(level);
    this.rimPatches = segments.map(({ x, y, exitIds }, index) => {
      const image = scene.add.image(x, y, table, `rim-${index}`).setOrigin(0).setScale(1 / density).setVisible(false);
      this.layer.add(image);
      return { image, exitIds };
    });
    this.compactSides = compactSides;
    for (const dock of docks) {
      const { direction, exit, depth } = dock;
      let { x, y } = dock;
      let plate: Belt["plate"];
      let track: Belt["track"];
      // Two perpendicular exits can meet in the same missing corner cell.
      // Extend both tracks through a shared mounting plate to separate their heads.
      if (docks.some(other => other !== dock && Math.abs(other.x - x) < (other.w + dock.w) / 2
        && Math.abs(other.y - y) < (other.h + dock.h) / 2)) {
        plate = scene.add.rectangle(x, y, dock.w, dock.h, BOARD_THEMES[variant].plate);
        const trackWidth = direction.x ? depth : 7;
        const trackHeight = direction.y ? CELL : 7;
        track = scene.add.container(x, y, [
          scene.add.rectangle(0, 0, trackWidth, trackHeight, BOARD_THEMES[variant].track),
          scene.add.rectangle(0, 0, direction.x ? trackWidth : 3, direction.y ? trackHeight : 3,
            Phaser.Display.Color.HexStringToColor(colors[exit.color]).color),
        ]);
        this.layer.addAt(plate, 1);
        this.layer.add(track);
        x += direction.x * depth;
        y += direction.y * CELL;
      }
      const image = scene.add.image(x, y, beltTexture(scene, exit.color, exit.width))
        .setDisplaySize(exit.width * CELL, depth).setAngle(exit.side * 90);
      const { receiverFrame } = dock;
      const sleigh = receiverFrame.startsWith("sleigh");
      const horizontalEdge = direction.y !== 0;
      const halfW = (horizontalEdge ? exit.width * CELL : depth) / 2;
      const halfH = (horizontalEdge ? 1 : exit.width) * CELL / 2;
      const sidePadding = this.compactSides ? 0 : 5;
      this.left = Math.min(this.left, x - halfW - sidePadding);
      this.right = Math.max(this.right, x + halfW + sidePadding);
      this.top = Math.min(this.top, y - halfH - 5);
      this.bottom = Math.max(this.bottom, y + halfH + 5);
      const elf = sprite(scene, "elf-idle", 0, 0).setDisplaySize(CELL * 0.86, CELL * 1.08);
      const receiverArt = sprite(scene, receiverFrame, 0, 0)
        .setDisplaySize(CELL * (sleigh ? 1.24 : 0.86), CELL * (sleigh ? 0.62 : 1))
        .setFlipX(sleigh && exit.side === Side.Left);
      const parcelFrame = giftTexture(scene, { id: 0, color: exit.color, x: 0, y: 0, w: 1, h: 1 }, CELL);
      const parcels = receiverParcelLayout(MAX_RECEIVER_PARCELS, sleigh, receiverArt.flipX).map(({ x, y }) =>
        scene.add.image(x, y, parcelFrame.texture.key, parcelFrame.name).setScale(GIFT_SCALE * 0.35).setVisible(false));
      const receiver = scene.add.container(0, 0, [receiverArt, ...parcels])
        .setSize(receiverArt.displayWidth, receiverArt.displayHeight);
      const { mouthX, mouthY } = dock;
      const art = entranceTextures(scene, dock.mouthWidth, colors[exit.color], density, variant);
      const mouth = scene.add.image(mouthX, mouthY, art.mouth).setAngle(exit.side * 90).setScale(1 / density);
      const mouthGlow = scene.add.image(mouthX, mouthY, art.glow)
        .setAngle(exit.side * 90).setScale(1 / density).setAlpha(0.76).setVisible(false);
      const chevrons = scene.add.image(mouthX, mouthY, art.chevrons)
        .setAngle(exit.side * 90).setScale(1 / density).setAlpha(0.8);
      const entranceTween = reduceMotion ? undefined : scene.tweens.addCounter({
        from: 0, to: 1, duration: 900, loop: -1,
        onUpdate: tween => {
          const progress = tween.getValue() ?? 0;
          const offset = (progress - 0.5) * 8;
          const pulse = Math.sin(Math.PI * progress);
          chevrons.setPosition(mouthX + direction.x * offset, mouthY + direction.y * offset)
            .setAlpha(0.26 + 0.54 * pulse);
          if (mouthGlow.visible) mouthGlow.setAlpha(0.65 + 0.22 * pulse);
        },
      });
      this.layer.add([image, receiver, elf]);
      this.belts.set(exit.id, { image, plate, track, mouth, mouthGlow, chevrons, entranceTween, elf, receiver, parcels, sleigh,
        color: exit.color, side: exit.side });
    }
    this.placeReceivers();
    for (const { image, receiver, mouth, mouthGlow, chevrons } of this.belts.values()) {
      this.layer.add([mouth, mouthGlow, chevrons]);
      for (const part of [image, receiver]) part.setData({ boardX: part.x, boardY: part.y });
    }
    this.giftOutline = scene.add.image(0, 0, "__WHITE").setOrigin(0).setVisible(false);
    this.giftShadow = scene.add.image(0, 0, "__WHITE").setOrigin(0).setVisible(false);
    this.layer.add([this.giftShadow, this.giftOutline]);
    this.layout();
  }

  setEntrancePaused(paused: boolean): void {
    this.arrowsPaused = paused;
    for (const parcel of this.parcels) {
      if (parcel instanceof AxisParcel) parcel.setIdlePaused(paused);
    }
    for (const { entranceTween } of this.belts.values()) {
      if (paused) entranceTween?.pause();
      else entranceTween?.resume();
    }
  }

  private placeReceivers(): void {
    for (const upper of [true, false]) {
      const edge = upper ? this.top : this.bottom;
      const groups = [...this.belts.values()].filter(({ side, image }) =>
        (side === Side.Top || ((side === Side.Left || side === Side.Right) && image.y <= this.height / 2)) === upper
      ).sort((a, b) => a.image.x - b.image.x);
      const slot = CELL * 1.94;
      const capacity = Math.max(1, Math.floor((this.right - this.left) / slot));
      for (let start = 0; start < groups.length; start += capacity) {
        const row = groups.slice(start, start + capacity);
        const y = edge + (upper ? -1 : 1) * (0.64 + Math.floor(start / capacity) * 1.13) * CELL;
        let next = this.left;
        row.forEach((belt, index) => {
          const x = Phaser.Math.Clamp(belt.image.x - slot / 2, next, this.right - (row.length - index) * slot);
          next = x + slot;
          belt.elf.setPosition(x + CELL * 0.43, y);
          belt.receiver.setPosition(x + slot - belt.receiver.displayWidth / 2, y + (CELL * 1.08 - belt.receiver.displayHeight) / 2);
        });
        this.top = Math.min(this.top, y - CELL * 0.54);
        this.bottom = Math.max(this.bottom, y + CELL * 0.54);
      }
    }
  }

  layout(): void {
    const stageTop = 136;
    const stageBottom = this.stageBottom;
    const scale = Math.min((WIDTH - (this.compactSides ? 22 : 32)) / (this.right - this.left),
      (stageBottom - stageTop) / (this.bottom - this.top));
    this.layer.setScale(scale).setPosition((WIDTH - (this.left + this.right) * scale) / 2,
      (stageTop + stageBottom - (this.top + this.bottom) * scale) / 2);
    // Snap resting centers after the board fit, in backing-canvas pixels.
    const { zoomX, zoomY } = this.scene.cameras.main;
    for (const { image, receiver } of this.belts.values()) {
      for (const part of [image, receiver]) {
        const x = Math.round((this.layer.x + part.getData("boardX") * scale) * zoomX) / zoomX;
        const y = Math.round((this.layer.y + part.getData("boardY") * scale) * zoomY) / zoomY;
        part.setPosition((x - this.layer.x) / scale, (y - this.layer.y) / scale);
      }
    }
  }

  tutorialAnchor(gift: GiftDef): Cell {
    return {
      x: this.layer.x + (gift.x + gift.w / 2) * CELL * this.layer.scaleX,
      y: this.layer.y + this.top * this.layer.scaleY,
    };
  }

  private inGrabArea(gift: GiftDef, col: number, row: number, padding: number): boolean {
    if (col < -padding || col >= gift.w + padding || row < -padding || row >= gift.h + padding) return false;
    const cells = gift.cells;
    if (!cells) return true;
    for (let i = 0; i < cells.length; i++) {
      const { x, y } = cells[i];
      if (col >= x - padding && col < x + 1 + padding && row >= y - padding && row < y + 1 + padding) return true;
    }
    return false;
  }

  addGift(gift: GiftDef, pick: (pointer: Phaser.Input.Pointer, gift: GiftDef) => void): Parcel {
    const frame = giftTexture(this.scene, gift, CELL);
    const face = this.scene.add.image(gift.x * CELL + 3, gift.y * CELL + 3, frame.texture.key, frame.name).setOrigin(0);
    const arrows = axisArrowTexture(this.scene, gift, CELL);
    const image = arrows ? new AxisParcel(this.scene, face, arrows, gift, CELL, this.reduceMotion) : face.setScale(GIFT_SCALE);
    if (image instanceof AxisParcel) image.setIdlePaused(this.arrowsPaused);
    image.setData("gift", gift);
    const hitAreaCallback: Phaser.Types.Input.HitAreaCallback = (_area, x, y) => {
      // Different sprite transforms can introduce tiny rounding differences at shared edges.
      const boardX = Phaser.Math.RoundTo(image.x + x * image.scaleX, -6);
      const boardY = Phaser.Math.RoundTo(image.y + y * image.scaleY, -6);
      const displayScale = this.scene.scale.displayScale;
      const cellCssSize = CELL * this.layer.scaleX / Math.max(displayScale.x / this.scene.cameras.main.zoomX, displayScale.y / this.scene.cameras.main.zoomY);
      const padding = Math.max(0, (MIN_GRAB / cellCssSize - 1) / 2);
      if (!this.inGrabArea(gift, (boardX - image.x + 3) / CELL, (boardY - image.y + 3) / CELL, padding)) return false;
      let closest = Infinity;
      let winner: number | undefined;
      for (let i = 0; i < this.parcels.length; i++) {
        const parcel = this.parcels[i];
        const shape: GiftDef = parcel.getData("gift");
        const id = shape.id;
        const col = (boardX - parcel.x + 3) / CELL;
        const row = (boardY - parcel.y + 3) / CELL;
        if (this.inGrabArea(shape, col, row, 0)) return id === gift.id;
        if (!this.inGrabArea(shape, col, row, padding)) continue;
        const distance = (col - shape.w / 2) ** 2 + (row - shape.h / 2) ** 2;
        if (distance > closest || (distance === closest && winner !== undefined && id > winner)) continue;
        closest = distance;
        winner = id;
      }
      return winner === gift.id;
    };
    face.setInteractive({ hitArea: gift, hitAreaCallback, useHandCursor: true });
    face.on("pointerdown", (pointer: Phaser.Input.Pointer) => pick(pointer, gift));
    this.layer.add(image);
    this.layer.bringToTop(this.giftOutline);
    this.gifts.set(gift.id, image);
    this.parcels.push(image);
    image.once(Phaser.GameObjects.Events.DESTROY, () => {
      this.parcels.splice(this.parcels.indexOf(image), 1);
    });
    return image;
  }

  highlight(gift?: GiftDef): void {
    const previous = this.selected instanceof AxisParcel ? this.selected.face : this.selected;
    if (this.selected instanceof AxisParcel) this.selected.setDragging(false);
    const preFX = previous?.preFX;
    if (this.glow && preFX) {
      preFX.remove(this.glow);
      if (preFX.list.length === 0) preFX.disable();
    }
    this.glow = undefined;
    this.selected = undefined;
    this.highlightMouths(gift?.color);
    this.giftOutline.setVisible(false);
    this.giftShadow.setVisible(false);
    if (!gift) return;
    const selected = this.gifts.get(gift.id);
    if (!selected) return;
    this.selected = selected;
    if (selected instanceof AxisParcel) selected.setDragging(true);
    this.layer.bringToTop(this.giftShadow);
    this.layer.bringToTop(selected);
    this.layer.bringToTop(this.giftOutline);
    this.giftOutline.setTexture(selectionTexture(this.scene, gift, false)).setVisible(true);
    this.giftShadow.setTexture(selectionTexture(this.scene, gift, true)).setVisible(true);
    this.moveSelection(selected.x, selected.y);
    const face = selected instanceof AxisParcel ? selected.face : selected;
    const { game } = this.scene;
    if (!game.config.disablePreFX && game.renderer.type === Phaser.WEBGL && face.preFX) {
      face.preFX.setPadding(8);
      this.glow = face.preFX.addGlow(0xffdf99, 2, 0, false);
    }
  }

  highlightMouths(selected?: GiftColor): void {
    if (this.highlightedColor === selected) return;
    this.highlightedColor = selected;
    for (const { color, mouthGlow } of this.belts.values()) {
      mouthGlow.setVisible(color === selected);
    }
  }

  landParcel(parcel: Phaser.GameObjects.Image): void {
    parcel.setVisible(true);
    if (this.reduceMotion) return;
    this.scene.tweens.add({
      targets: parcel, y: { from: parcel.y - 7, to: parcel.y },
      scale: { from: parcel.scale * 0.8, to: parcel.scale }, duration: 180, ease: "Back.easeOut",
    });
  }

  moveSelection(x: number, y: number): void {
    this.selected?.setPosition(x, y);
    const scale = (this.selected?.scaleX ?? GIFT_SCALE) / GIFT_SCALE;
    const padding = HIGHLIGHT_PADDING * scale;
    const rasterScale = scale / Math.ceil(this.scene.cameras.main.zoom);
    this.giftOutline.setPosition(x - padding, y - padding).setScale(rasterScale);
    this.giftShadow.setPosition(x + 3 - padding, y + 6 - padding).setScale(rasterScale);
  }

  retireColor(completed: GiftColor, snow: Phaser.GameObjects.Particles.ParticleEmitter): void {
    audio.play("color_complete");
    for (const [id, belt] of this.belts) {
      if (belt.color !== completed) continue;
      this.belts.delete(id);
      belt.entranceTween?.remove();
      const { image, elf, receiver, sleigh, side } = belt;
      const direction = outward[side];
      const x = ((direction.x < 0 ? 0 : WIDTH) - this.layer.x) / this.layer.scaleX + direction.x * CELL;
      const y = ((direction.y < 0 ? 0 : HEIGHT) - this.layer.y) / this.layer.scaleY + direction.y * CELL;
      if (sleigh) {
        this.scene.tweens.add({
          targets: receiver, x: direction.x ? x : receiver.x, y: direction.y ? y : receiver.y,
          angle: direction.y * 12, duration: 580, ease: "Quad.easeIn",
          onComplete: () => receiver.destroy(),
        });
      } else {
        this.scene.tweens.add({
          targets: receiver, scaleX: 0, scaleY: 0, duration: 220, ease: "Back.easeIn",
          onComplete: () => {
            snow.explode(12, receiver.x, receiver.y);
            receiver.destroy();
          },
        });
      }
      this.pose(belt, "cheer");
      this.scene.tweens.add({
        targets: elf, angle: { from: -11, to: 11 }, duration: 58, yoyo: true, repeat: 1,
        onComplete: () => {
          this.pose(belt, "idle");
          const startX = elf.x;
          const startY = elf.y;
          this.scene.tweens.addCounter({
            from: 0, to: 1, duration: 400,
            onUpdate: tween => {
              const progress = tween.getValue() ?? 0;
              const step = Math.sin(progress * Math.PI * 8);
              elf.setPosition(direction.x ? Phaser.Math.Linear(startX, x, progress) : startX,
                (direction.y ? Phaser.Math.Linear(startY, y, progress) : startY) - Math.abs(step) * 5);
              elf.setAngle(step * 8);
            },
            onComplete: () => elf.destroy(),
          });
        },
      });
      if (!this.reduceMotion) {
        this.scene.tweens.addCounter({
          from: 0, to: 1, duration: FRAME_CLOSE_MS, delay: BELT_FADE_DELAY + BELT_FADE_MS - FRAME_CLOSE_MS,
          ease: "Sine.easeOut", onUpdate: tween => this.closeFrame(id, tween.getValue() ?? 0),
        });
      }
      this.scene.tweens.add({
        targets: [image, belt.plate, belt.track, belt.mouth, belt.mouthGlow, belt.chevrons].filter(Boolean),
        alpha: 0, delay: BELT_FADE_DELAY, duration: BELT_FADE_MS, ease: "Sine.easeOut",
        onComplete: () => {
          this.closeFrame(id, 1);
          image.destroy();
          belt.plate?.destroy();
          belt.track?.destroy();
          belt.mouth.destroy();
          belt.mouthGlow.destroy();
          belt.chevrons.destroy();
        },
      });
    }
  }

  private closeFrame(id: number, progress: number): void {
    this.frameProgress.set(id, Math.max(this.frameProgress.get(id) ?? 0, progress));
    for (const { image, exitIds } of this.rimPatches) {
      if (!exitIds.includes(id)) continue;
      let alpha = 1;
      for (const exitId of exitIds) alpha = Math.min(alpha, this.frameProgress.get(exitId) ?? 0);
      image.setVisible(alpha > 0).setAlpha(alpha);
    }
  }

  pose(belt: Belt, pose: "idle" | "pack" | "cheer"): void {
    const { key, frame } = frameFor(this.scene, `elf-${pose}`);
    belt.elf.setTexture(key, frame).setDisplaySize(CELL * 0.86, CELL * 1.08);
  }
}
