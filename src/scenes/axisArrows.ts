import Phaser from "phaser";
import { Axis, type GiftDef } from "../shared/types";
import { GIFT_SCALE } from "./giftTexture";

import { axisArrowAnchors, SKETCH_CELL, TIP_INSET, type Footprint } from "./axisArrowAnchors";

const DENSITY = 1 / GIFT_SCALE;
const NUDGE = 1.5;

export function axisArrowTexture(scene: Phaser.Scene, gift: Footprint, cell: number): string | undefined {
  const anchors = axisArrowAnchors(gift, cell);
  if (!anchors.length) return;
  const key = `axis-arrows-${gift.axis}-${gift.w}x${gift.h}-${cell}-${anchors.map(({ x, y }) => `${x},${y}`).join("_")}`;
  if (scene.textures.exists(key)) return key;

  const texture = scene.textures.createCanvas(key, gift.w * cell * DENSITY, gift.h * cell * DENSITY)!;
  const ctx = texture.context;
  const arrow = new Path2D("M-9 -8L0 0 -9 8 -9 4 -13 4 -13 -4 -9 -4Z");
  ctx.scale(DENSITY, DENSITY);
  ctx.fillStyle = "#fff0ca";
  ctx.strokeStyle = "#422835";
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  for (const { x, y, angle } of anchors) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(cell / SKETCH_CELL, cell / SKETCH_CELL);
    ctx.fill(arrow);
    ctx.stroke(arrow);
    ctx.restore();
  }
  texture.refresh();
  return key;
}

export type Parcel = Phaser.GameObjects.Image | AxisParcel;

// Use the board's native container transforms for the gift and its one overlay.
export class AxisParcel extends Phaser.GameObjects.Container {
  private readonly arrows: Phaser.GameObjects.Image;
  private readonly pulse?: Phaser.Tweens.Tween;
  private fade?: Phaser.Tweens.Tween;
  private dragging = false;
  private idlePaused = false;

  constructor(scene: Phaser.Scene, readonly face: Phaser.GameObjects.Image, key: string,
    gift: GiftDef, cell: number, private readonly reduceMotion: boolean) {
    super(scene, face.x, face.y);
    this.add(face.setPosition(0, 0));
    this.setSize(face.width, face.height).setScale(GIFT_SCALE);
    this.arrows = scene.add.image(0, 0, key);
    this.add(this.arrows);
    this.setOrigin(0);
    if (!reduceMotion) {
      const horizontal = gift.axis === Axis.Horizontal;
      const radius = (horizontal ? gift.w : gift.h) * cell / 2 - TIP_INSET * cell / SKETCH_CELL;
      this.pulse = scene.tweens.add({
        targets: this.arrows,
        [horizontal ? "scaleX" : "scaleY"]: { from: 1, to: 1 + NUDGE * cell / SKETCH_CELL / radius },
        duration: 450, yoyo: true, repeat: -1, ease: "Sine.InOut",
        delay: 180 + gift.id % 5 * 90,
      });
    }
    this.once("destroy", () => {
      this.pulse?.remove();
      this.fade?.remove();
    });
  }

  setOrigin(origin: number): this {
    this.face.setOrigin(origin);
    this.arrows.setPosition(this.arrows.width / 2 - 3 * DENSITY - origin * this.width,
      this.arrows.height / 2 - 3 * DENSITY - origin * this.height);
    return this;
  }

  setDragging(dragging: boolean): void {
    if (dragging === this.dragging) return;
    this.dragging = dragging;
    this.fade?.remove();
    const alpha = dragging ? 0.4 : 1;
    if (this.reduceMotion) this.arrows.setAlpha(alpha);
    else this.fade = this.scene.tweens.add({
      targets: this.arrows, alpha, duration: 80, ease: "Sine.Out",
      onComplete: () => { this.fade = undefined; },
    });
    if (dragging) {
      this.pulse?.pause();
      this.arrows.setScale(1);
    } else {
      this.pulse?.restart();
      if (this.idlePaused) this.pulse?.pause();
    }
  }

  setIdlePaused(paused: boolean): void {
    this.idlePaused = paused;
    if (paused || this.dragging) this.pulse?.pause();
    else this.pulse?.resume();
  }
}
