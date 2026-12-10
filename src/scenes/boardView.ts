import Phaser from "phaser";
import { audio } from "./audio/AudioBus";
import { Side, type Cell, type ExitDef, type GiftColor, type GiftDef, type LevelData } from "../shared/types";
import { GIFT_SCALE, giftOutline, giftTexture, hasJoinedWrap } from "./giftTexture";
import { HEIGHT, WIDTH, boardWidth, exitFace, outward } from "./geometry";
import { frameFor, palette, sprite } from "./presentation";

export const CELL = 64;
export const CONVEYOR_FAREWELL_MS = 720;
const MIN_GRAB = 46;
const RECEIVERS = ["sleigh-0", "sleigh-1", "sack-0", "sack-1"] as const;

interface Belt {
  image: Phaser.GameObjects.Image;
  plate?: Phaser.GameObjects.Graphics;
  track?: Phaser.GameObjects.Graphics;
  elf: Phaser.GameObjects.Image;
  receiver: Phaser.GameObjects.Image;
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

// Keep the colour badge upright while the belt and its chevrons face the exit.
function beltTexture(scene: Phaser.Scene, color: GiftColor, width: number, side: Side): string {
  const artWidth = Math.min(width, 2);
  const frame = imageFrame(scene, `belt-${color}-${artWidth}`);
  const density = Math.min(frame.cutHeight / CELL, Math.max(2, Math.ceil(scene.cameras.main.zoom)));
  const key = `${frame.texture.key}-dock-${color}-${width}-${side}-${density}`;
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
  // Repeat the outer roller strip on extra-wide docks so the badge stays circular.
  const extra = (width - artWidth) * CELL / 2;
  if (extra > 0) {
    const strip = frame.cutWidth / 4;
    const source = frame.source.image as CanvasImageSource;
    ctx.drawImage(source, frame.cutX, frame.cutY, strip, frame.cutHeight, 0, 0, extra, CELL);
    ctx.drawImage(source, frame.cutX + frame.cutWidth - strip, frame.cutY, strip, frame.cutHeight,
      w - extra, 0, extra, CELL);
  }
  drawFrame(ctx, frame, extra, 0, artWidth * CELL, CELL);
  ctx.save();
  ctx.translate(w / 2, CELL / 2);
  ctx.rotate(-side * Math.PI / 2);
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0, Math.PI * 2);
  ctx.clip();
  const badgeWidth = artWidth * CELL;
  drawFrame(ctx, frame, -badgeWidth / 2, -CELL / 2, badgeWidth, CELL);
  ctx.restore();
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

export class BoardView {
  readonly layer: Phaser.GameObjects.Container;
  readonly gifts = new Map<number, Phaser.GameObjects.Image>();
  readonly belts = new Map<number, Belt>();
  private selection: Phaser.GameObjects.Graphics;
  private giftOutline: Phaser.GameObjects.Graphics;
  private giftShadow: Phaser.GameObjects.Graphics;
  private dropOutline: Phaser.GameObjects.Graphics;
  private glow?: Phaser.FX.Glow;
  private selected?: Phaser.GameObjects.Image;
  private selectedGift?: GiftDef;
  private readonly width: number;
  private readonly height: number;
  private readonly compactSides: boolean;
  private left = -8;
  private right: number;
  private top = -8;
  private bottom: number;

  constructor(private readonly scene: Phaser.Scene, level: LevelData) {
    this.width = boardWidth(level.grid) * CELL;
    this.height = level.grid.length * CELL;
    this.right = this.width + 8;
    this.bottom = this.height + 8;
    this.layer = scene.add.container();
    this.cacheTable(level.grid);
    const sideCount = [Side.Left, Side.Right].filter(side => level.exits.some(exit => exit.side === side)).length;
    this.compactSides = this.width / CELL * MIN_GRAB + sideCount * (MIN_GRAB + 4) >
      WIDTH - 32;
    const docks = level.exits.flatMap(exit => {
      const face = exitFace(level.grid, exit);
      if (face === undefined) return [];
      const direction = outward[exit.side];
      const along = (exit.offset + exit.width / 2) * CELL;
      const across = (face + 0.5) * CELL;
      const depth = direction.x && this.compactSides ? CELL / 2 : CELL;
      const x = direction.x ? across + direction.x * (CELL + depth) / 2 : along;
      const y = direction.y ? across + direction.y * CELL : along;
      return [{ exit, direction, x, y, depth, w: direction.x ? depth : exit.width * CELL,
        h: direction.y ? CELL : exit.width * CELL }];
    });
    for (const dock of docks) {
      const { direction, exit, depth } = dock;
      let { x, y } = dock;
      let plate: Phaser.GameObjects.Graphics | undefined;
      let track: Phaser.GameObjects.Graphics | undefined;
      // Two perpendicular exits can meet in the same missing corner cell.
      // Extend both tracks through a shared mounting plate to separate their heads.
      if (docks.some(other => other !== dock && Math.abs(other.x - x) < (other.w + dock.w) / 2
        && Math.abs(other.y - y) < (other.h + dock.h) / 2)) {
        plate = scene.add.graphics();
        track = scene.add.graphics();
        this.layer.addAt(plate, 1);
        this.layer.add(track);
        plate.fillStyle(0xb78152).fillRect(x - dock.w / 2, y - dock.h / 2, dock.w, dock.h);
        const dx = direction.x * depth / 2;
        const dy = direction.y * CELL / 2;
        track.lineStyle(7, 0x795234).lineBetween(x - dx, y - dy, x + dx, y + dy);
        track.lineStyle(3, Phaser.Display.Color.HexStringToColor(palette(scene).giftColors[exit.color]).color)
          .lineBetween(x - dx, y - dy, x + dx, y + dy);
        x += direction.x * depth;
        y += direction.y * CELL;
      }
      const image = scene.add.image(x, y, beltTexture(scene, exit.color, exit.width, exit.side))
        .setDisplaySize(exit.width * CELL, depth).setAngle(exit.side * 90);
      // LevelData has no separate seed. Include the exit ID so ordering doesn't affect the choice.
      const rng = new Phaser.Math.RandomDataGenerator([`${level.id}:${exit.id}`]);
      const receiverFrame = RECEIVERS[rng.between(0, RECEIVERS.length - 1)];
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
      const receiver = sprite(scene, receiverFrame, 0, 0)
        .setDisplaySize(CELL * (sleigh ? 1.24 : 0.86), CELL * (sleigh ? 0.62 : 1))
        .setFlipX(sleigh && exit.side === Side.Left);
      this.layer.add([image, receiver, elf]);
      this.belts.set(exit.id, { image, plate, track, elf, receiver, sleigh, color: exit.color, side: exit.side });
    }
    this.placeReceivers();
    for (const { image, receiver } of this.belts.values()) {
      for (const part of [image, receiver]) part.setData({ boardX: part.x, boardY: part.y });
    }
    this.selection = scene.add.graphics();
    this.giftOutline = scene.add.graphics();
    this.giftShadow = scene.add.graphics();
    this.dropOutline = scene.add.graphics();
    this.layer.add([this.selection, this.giftShadow, this.giftOutline, this.dropOutline]);
    this.layout();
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
    const stageBottom = HEIGHT - 114;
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
    return !gift.cells || gift.cells.some(cell =>
      col >= cell.x - padding && col < cell.x + 1 + padding &&
      row >= cell.y - padding && row < cell.y + 1 + padding);
  }

  addGift(gift: GiftDef, pick: (pointer: Phaser.Input.Pointer, gift: GiftDef) => void): Phaser.GameObjects.Image {
    const frame = giftTexture(this.scene, gift, CELL);
    const image = this.scene.add.image(gift.x * CELL + 3, gift.y * CELL + 3, frame.texture.key, frame.name)
      .setScale(GIFT_SCALE)
      .setOrigin(0);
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
      for (const [id, parcel] of this.gifts) {
        const shape: GiftDef = parcel.getData("gift");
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
    image.setInteractive({ hitArea: gift, hitAreaCallback, useHandCursor: true });
    image.on("pointerdown", (pointer: Phaser.Input.Pointer) => pick(pointer, gift));
    this.layer.add(image);
    this.layer.bringToTop(this.selection);
    this.layer.bringToTop(this.giftOutline);
    this.gifts.set(gift.id, image);
    return image;
  }

  highlight(gift?: GiftDef): void {
    if (this.glow && this.selected?.preFX) this.selected.preFX.remove(this.glow);
    this.glow = undefined;
    this.selected = undefined;
    this.selectedGift = undefined;
    this.selection.clear();
    this.giftOutline.clear();
    this.giftShadow.clear();
    this.dropOutline.clear();
    if (!gift) return;
    const selected = this.gifts.get(gift.id);
    if (!selected) return;
    this.selected = selected;
    this.selectedGift = gift;
    this.layer.bringToTop(this.giftShadow);
    this.layer.bringToTop(selected);
    this.layer.bringToTop(this.giftOutline);
    this.layer.bringToTop(this.dropOutline);
    this.giftOutline.lineStyle(4, 0xffe7ad, 1);
    this.giftShadow.fillStyle(0x3a2022, 0.48);
    if (gift.cells && hasJoinedWrap(gift)) {
      const outline = giftOutline(gift.cells, CELL);
      this.giftOutline.strokePoints(outline, true, true);
      this.giftShadow.fillPoints(outline, true);
    } else if (gift.cells) {
      for (const { x, y } of gift.cells) {
        this.giftOutline.strokeRoundedRect(x * CELL, y * CELL, CELL - 6, CELL - 6, 8);
        this.giftShadow.fillRoundedRect(x * CELL, y * CELL, CELL - 6, CELL - 6, 8);
      }
    } else {
      this.giftOutline.strokeRoundedRect(0, 0, selected.width * GIFT_SCALE, selected.height * GIFT_SCALE, 8);
      this.giftShadow.fillRoundedRect(0, 0, selected.width * GIFT_SCALE, selected.height * GIFT_SCALE, 8);
    }
    this.moveSelection(selected.x, selected.y);
    this.selection.lineStyle(4, 0xffe7ad, 1);
    for (const { image, color, side } of this.belts.values()) {
      if (color !== gift.color) continue;
      const vertical = side === Side.Left || side === Side.Right;
      const w = vertical ? image.displayHeight : image.displayWidth;
      const h = vertical ? image.displayWidth : image.displayHeight;
      this.selection.strokeRoundedRect(image.x - w / 2, image.y - h / 2, w, h, 7);
    }
    if (this.scene.game.renderer.type === Phaser.WEBGL && selected.preFX) {
      selected.preFX.setPadding(8);
      this.glow = selected.preFX.addGlow(0xffdf99, 2, 0, false);
    }
  }

  previewDrop(target: Cell, exit?: ExitDef): void {
    const gift = this.selectedGift;
    if (!gift) return;
    const outline = this.dropOutline.clear();
    const width = 2 / this.layer.scaleX;
    const dash = (x1: number, y1: number, x2: number, y2: number) => {
      const length = Math.hypot(x2 - x1, y2 - y1);
      for (let start = 0; start < length; start += 5 * width) {
        const end = Math.min(length, start + 3 * width);
        outline.lineStyle(width + 2, 0x482621)
          .lineBetween(x1 + (x2 - x1) * start / length, y1 + (y2 - y1) * start / length,
            x1 + (x2 - x1) * end / length, y1 + (y2 - y1) * end / length);
        outline.lineStyle(width, 0xfff4db)
          .lineBetween(x1 + (x2 - x1) * start / length, y1 + (y2 - y1) * start / length,
            x1 + (x2 - x1) * end / length, y1 + (y2 - y1) * end / length);
      }
    };
    const box = (left: number, top: number, right: number, bottom: number) => {
      dash(left, top, right, top);
      dash(right, top, right, bottom);
      dash(right, bottom, left, bottom);
      dash(left, bottom, left, top);
    };
    const belt = exit && this.belts.get(exit.id);
    if (belt && exit) {
      const image = belt.image;
      const vertical = exit.side === Side.Left || exit.side === Side.Right;
      const halfW = (vertical ? image.displayHeight : image.displayWidth) / 2;
      const halfH = (vertical ? image.displayWidth : image.displayHeight) / 2;
      box(image.x - halfW, image.y - halfH, image.x + halfW, image.y + halfH);
      return;
    }
    const x = target.x * CELL;
    const y = target.y * CELL;
    const cells = gift.cells;
    if (!cells) {
      box(x, y, x + gift.w * CELL, y + gift.h * CELL);
      return;
    }
    for (const cell of cells) {
      const left = x + cell.x * CELL;
      const top = y + cell.y * CELL;
      if (!cells.some(other => other.x === cell.x && other.y === cell.y - 1)) dash(left, top, left + CELL, top);
      if (!cells.some(other => other.x === cell.x + 1 && other.y === cell.y)) dash(left + CELL, top, left + CELL, top + CELL);
      if (!cells.some(other => other.x === cell.x && other.y === cell.y + 1)) dash(left + CELL, top + CELL, left, top + CELL);
      if (!cells.some(other => other.x === cell.x - 1 && other.y === cell.y)) dash(left, top + CELL, left, top);
    }
  }

  moveSelection(x: number, y: number): void {
    this.selected?.setPosition(x, y);
    const scale = (this.selected?.scaleX ?? GIFT_SCALE) / GIFT_SCALE;
    this.giftOutline.setPosition(x, y).setScale(scale);
    this.giftShadow.setPosition(x + 3, y + 6).setScale(scale);
  }

  retireColor(completed: GiftColor, snow: Phaser.GameObjects.Particles.ParticleEmitter): void {
    audio.play("color_complete");
    for (const [id, belt] of this.belts) {
      if (belt.color !== completed) continue;
      this.belts.delete(id);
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
      this.scene.tweens.add({
        targets: [image, belt.plate, belt.track].filter(Boolean), alpha: 0, delay: 130, duration: 340, ease: "Sine.easeOut",
        onComplete: () => {
          image.destroy();
          belt.plate?.destroy();
          belt.track?.destroy();
        },
      });
    }
  }

  pose(belt: Belt, pose: "idle" | "pack" | "cheer"): void {
    const { key, frame } = frameFor(this.scene, `elf-${pose}`);
    belt.elf.setTexture(key, frame).setDisplaySize(CELL * 0.86, CELL * 1.08);
  }

  private cacheTable(grid: string[]): void {
    const key = "workshop-table-current";
    const density = Math.ceil(this.scene.cameras.main.zoom);
    const texture = this.scene.textures.createCanvas(key, (this.width + 16) * density, (this.height + 16) * density)!;
    const tile = imageFrame(this.scene, "tile");
    const hole = imageFrame(this.scene, "hole");
    const ctx = texture.context;
    ctx.scale(density, density);
    ctx.translate(8, 8);
    // Paint each molding layer across all cells before the next. Adjacent edges
    // disappear under the tiles while islands and concave corners keep their rim.
    for (const [padding, fill] of [[8, "#754631"], [6, "#bd8658"], [3, "#ffe1a6"]] as const) {
      ctx.fillStyle = fill;
      grid.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          if (row[x] === " ") continue;
          ctx.beginPath();
          ctx.roundRect(x * CELL - padding, y * CELL - padding, CELL + 2 * padding, CELL + 2 * padding, padding);
          ctx.fill();
        }
      });
    }
    grid.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === "." || row[x] === "#") {
          drawFrame(texture.context, row[x] === "." ? tile : hole, x * CELL, y * CELL, CELL, CELL);
        }
      }
    });
    texture.refresh();
    const table = this.scene.add.image(-8, -8, key).setOrigin(0).setScale(1 / density);
    this.layer.add(table);
    table.once(Phaser.GameObjects.Events.DESTROY, () => this.scene.textures.remove(key));
  }
}
