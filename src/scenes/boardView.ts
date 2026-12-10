import Phaser from "phaser";
import { Axis, Side, type GiftDef, type LevelData } from "../shared/types";
import { boardWidth, exitFace, outward } from "./geometry";
import { frameFor, sprite } from "./presentation";

export const CELL = 64;

interface Belt {
  image: Phaser.GameObjects.Image;
  elf: Phaser.GameObjects.Image;
  sleigh: Phaser.GameObjects.Image;
  color: number;
  side: Side;
}

function imageFrame(scene: Phaser.Scene, name: string): Phaser.Textures.Frame {
  const { key, frame } = frameFor(scene, name);
  return scene.textures.getFrame(key, frame);
}

function drawFrame(ctx: CanvasRenderingContext2D, frame: Phaser.Textures.Frame, x: number, y: number, w: number, h: number): void {
  ctx.drawImage(frame.source.image as CanvasImageSource, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, x, y, w, h);
}

function giftTexture(scene: Phaser.Scene, gift: GiftDef): string {
  const atlas = imageFrame(scene, `gift-${gift.color}`);
  const key = `${atlas.texture.key}-gift-${gift.color}-${gift.w}x${gift.h}-${gift.axis ?? Axis.Any}`;
  if (scene.textures.exists(key)) return key;
  const width = CELL * gift.w - 6;
  const height = CELL * gift.h - 6;
  const texture = scene.textures.createCanvas(key, width, height)!;
  const ctx = texture.context;
  // Spread the edge strips across a rectangular gift while keeping its central symbol square.
  const sx = [0, atlas.cutWidth * 0.2, atlas.cutWidth * 0.8, atlas.cutWidth];
  const sy = [0, atlas.cutHeight * 0.2, atlas.cutHeight * 0.8, atlas.cutHeight];
  const dx = [0, width / 2 - 17.4, width / 2 + 17.4, width];
  const dy = [0, height / 2 - 17.4, height / 2 + 17.4, height];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      ctx.drawImage(atlas.source.image as CanvasImageSource, atlas.cutX + sx[col], atlas.cutY + sy[row],
        sx[col + 1] - sx[col], sy[row + 1] - sy[row], dx[col], dy[row],
        dx[col + 1] - dx[col], dy[row + 1] - dy[row]);
    }
  }
  if (gift.axis === Axis.Horizontal || gift.axis === Axis.Vertical) {
    ctx.fillStyle = "#231c25";
    ctx.beginPath();
    ctx.roundRect(5, 5, 19, 19, 5);
    ctx.fill();
    ctx.font = "bold 17px Arial";
    ctx.fillStyle = "#fff5dc";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(gift.axis === Axis.Horizontal ? "↔" : "↕", 14.5, 14.5);
  }
  texture.refresh();
  return key;
}

export class BoardView {
  readonly layer: Phaser.GameObjects.Container;
  readonly gifts = new Map<number, Phaser.GameObjects.Image>();
  readonly belts = new Map<number, Belt>();
  private selection: Phaser.GameObjects.Graphics;
  private glow?: Phaser.FX.Glow;
  private selected?: Phaser.GameObjects.Image;
  private readonly width: number;
  private readonly height: number;

  constructor(private readonly scene: Phaser.Scene, level: LevelData) {
    this.width = boardWidth(level.grid) * CELL;
    this.height = level.grid.length * CELL;
    this.layer = scene.add.container();
    this.cacheTable(level.grid);
    for (const exit of level.exits) {
      const face = exitFace(level.grid, exit);
      if (face === undefined) continue;
      const direction = outward[exit.side];
      const along = (exit.offset + exit.width / 2) * CELL;
      const across = (face + 0.5) * CELL;
      const x = direction.x ? across + direction.x * CELL * 0.68 : along;
      const y = direction.y ? across + direction.y * CELL * 0.68 : along;
      const image = sprite(scene, `belt-${exit.color}-${exit.width}`, x, y)
        .setDisplaySize(exit.width * CELL - 5, CELL * 0.39).setAngle(exit.side * 90);
      const elf = sprite(scene, "elf-idle", x + direction.x * CELL * 0.45, y + direction.y * CELL * 0.45)
        .setDisplaySize(CELL * 0.57, CELL * 0.57);
      const sleigh = sprite(scene, "sleigh", elf.x + direction.y * CELL * 0.45,
        elf.y - direction.x * CELL * 0.45).setDisplaySize(CELL * 0.54, CELL * 0.45);
      this.layer.add([image, sleigh, elf]);
      this.belts.set(exit.id, { image, elf, sleigh, color: exit.color, side: exit.side });
    }
    this.selection = scene.add.graphics();
    this.layer.add(this.selection);
    this.layout();
  }

  layout(): void {
    const { width, height } = this.scene.scale.gameSize;
    const scale = Math.min(1.06, (width - 28) / (this.width + 2.1 * CELL),
      (height - 322) / (this.height + 2.1 * CELL));
    this.layer.setScale(scale).setPosition((width - this.width * scale) / 2, height / 2 - this.height * scale / 2 + 17);
  }

  addGift(gift: GiftDef, pick: (pointer: Phaser.Input.Pointer, gift: GiftDef) => void): Phaser.GameObjects.Image {
    const image = this.scene.add.image(gift.x * CELL + 3, gift.y * CELL + 3, giftTexture(this.scene, gift))
      .setOrigin(0).setInteractive({ useHandCursor: true });
    image.on("pointerdown", (pointer: Phaser.Input.Pointer) => pick(pointer, gift));
    this.layer.add(image);
    this.layer.bringToTop(this.selection);
    this.gifts.set(gift.id, image);
    return image;
  }

  highlight(gift?: GiftDef): void {
    if (this.glow && this.selected?.preFX) this.selected.preFX.remove(this.glow);
    this.glow = undefined;
    this.selected = undefined;
    this.selection.clear();
    if (!gift) return;
    const selected = this.gifts.get(gift.id);
    if (!selected) return;
    this.selected = selected;
    this.selection.lineStyle(4, 0xffe7ad, 1)
      .strokeRoundedRect(selected.x, selected.y, selected.width, selected.height, 8);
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

  retireColor(completed: number): void {
    for (const [id, belt] of this.belts) {
      if (belt.color !== completed) continue;
      this.belts.delete(id);
      const { image, elf, sleigh, side } = belt;
      this.scene.tweens.add({
        targets: sleigh, x: sleigh.x + outward[side].x * CELL, y: sleigh.y + outward[side].y * CELL,
        alpha: 0, duration: 270, ease: "Quad.easeIn", onComplete: () => sleigh.destroy(),
      });
      this.scene.tweens.add({
        targets: [elf, image], alpha: 0, duration: 220, onComplete: () => { elf.destroy(); image.destroy(); },
      });
    }
  }

  pose(belt: Belt, pose: "idle" | "pack" | "cheer"): void {
    const { key, frame } = frameFor(this.scene, `elf-${pose}`);
    belt.elf.setTexture(key, frame).setDisplaySize(CELL * 0.57, CELL * 0.57);
  }

  private cacheTable(grid: string[]): void {
    const key = "workshop-table-current";
    const texture = this.scene.textures.createCanvas(key, this.width, this.height)!;
    const tile = imageFrame(this.scene, "tile");
    const hole = imageFrame(this.scene, "hole");
    grid.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === "." || row[x] === "#") {
          drawFrame(texture.context, row[x] === "." ? tile : hole, x * CELL, y * CELL, CELL, CELL);
        }
      }
    });
    texture.refresh();
    const table = this.scene.add.image(0, 0, key).setOrigin(0);
    this.layer.add(table);
    table.once(Phaser.GameObjects.Events.DESTROY, () => this.scene.textures.remove(key));
  }
}
