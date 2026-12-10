import Phaser from "phaser";
import { giftsOfColor } from "../core";
import { fitText } from "../i18n/fitText";
import { t } from "../i18n";
import { BOOSTER_KINDS, type BoosterKind, type MenuMeta } from "../meta";
import economy from "../meta/economy.json";
import { type GiftColor, type GiftRemoval, type GameState } from "../shared/types";
import { audio } from "./audio/AudioBus";
import type { BoardView } from "./boardView";
import type { Parcel } from "./axisArrows";
import { GIFT_SCALE } from "./giftTexture";
import { HEIGHT, WIDTH } from "./geometry";
import { color, label, palette, sprite } from "./presentation";

const ATLAS = "boosters";
const BAR_Y = 705;
const PICKER_Y = 630;
const SLOT = 72;
const ICE_SECONDS = economy.boosters.freezeSeconds;
const FX_DEPTH = 8;

type Image = Phaser.GameObjects.Image;
type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;
type Frame = { key: string; frame: string };
type Effect = "spark" | "smoke" | "snowflake_big";

const FX = {
  smoke: { cap: 12, size: 16, lifespan: 310, speed: 24, gravityY: -22 },
  spark: { cap: 18, size: 19, lifespan: 390, speed: 135, gravityY: 95 },
  snowflake_big: { cap: 16, size: 15, lifespan: 1250, speed: 42, gravityY: 64 },
};

interface Slot {
  kind: BoosterKind;
  face: Image;
  icon?: Image;
  badge?: Image;
  count?: Phaser.GameObjects.Text;
}

interface BoosterBoard {
  board: BoardView;
  timer: Phaser.GameObjects.Text;
  timerSlot: Image;
  timed: boolean;
  reduceMotion: boolean;
  canUse(): boolean;
  settleTime(): boolean;
  resumeClock(): void;
  state(): GameState;
  remove(ids: number[]): GiftRemoval;
  finish(result: GiftRemoval, colors: GiftColor[]): void;
}

export function preloadBoosterAtlas(scene: Phaser.Scene, level: number, unlocked: Record<BoosterKind, boolean>): void {
  if (!import.meta.env.VITE_HAS_BOOSTER_ATLAS || scene.textures.exists(ATLAS)) return;
  if (!BOOSTER_KINDS.some(kind => unlocked[kind] || level >= economy.boosters.unlockLevels[kind])) return;
  const base = `${import.meta.env.BASE_URL}assets/boosters`;
  scene.load.atlas(ATLAS, `${base}.png`, `${base}.json`);
}

export function boosterBoardBottom(unlocked: Record<BoosterKind, boolean>): number {
  if (unlocked.grinch) return PICKER_Y - SLOT / 2 - 7;
  return BAR_Y - SLOT / 2 - 10;
}

function snowflake(g: Phaser.GameObjects.Graphics, ink: number, radius: number): void {
  g.lineStyle(3, ink);
  for (let branch = 0; branch < 6; branch++) {
    const angle = branch * Math.PI / 3;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const x = 32 + dx * radius;
    const y = 32 + dy * radius;
    g.lineBetween(32, 32, x, y);
    g.lineBetween(x, y, x - dx * 7 + dy * 5, y - dy * 7 - dx * 5);
    g.lineBetween(x, y, x - dx * 7 - dy * 5, y - dy * 7 + dx * 5);
  }
}

function rocket(g: Phaser.GameObjects.Graphics): void {
  g.fillStyle(0xa6263c).fillTriangle(12, 49, 23, 31, 23, 51).fillTriangle(52, 49, 41, 31, 41, 51);
  g.fillStyle(0xffead0).fillRoundedRect(22, 20, 20, 29, 6);
  g.fillStyle(0xee605b).fillTriangle(22, 24, 32, 9, 42, 24);
  g.fillStyle(0x398fbd).fillCircle(32, 32, 5);
  g.fillStyle(0xffc247).fillTriangle(27, 48, 32, 60, 37, 48);
}

function grinch(g: Phaser.GameObjects.Graphics, grabbing: boolean): void {
  g.fillStyle(0x634133).fillEllipse(16, 43, 28, 33).fillTriangle(9, 36, 7, 20, 23, 33);
  g.fillStyle(0x7caa37).fillEllipse(35, 31, 37, 33);
  g.fillEllipse(grabbing ? 41 : 35, 49, 23, 15);
  g.fillStyle(0x325429).fillCircle(30, 30, 3).fillCircle(42, 30, 3);
  g.lineStyle(2, 0x325429).lineBetween(29, 37, 37, 40).lineBetween(37, 40, 43, 36);
  g.fillStyle(0xbf3945).fillTriangle(19, 22, 29, 5, 50, 22);
  g.fillStyle(0xffe9c4).fillRoundedRect(18, 19, 31, 5, 2).fillCircle(27, 7, 4);
}

function frameFor(scene: Phaser.Scene, name: string): Frame {
  if (scene.textures.exists(ATLAS) && scene.textures.get(ATLAS).has(name)) return { key: ATLAS, frame: name };
  const key = `booster-fallback-${name}`;
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    let size = 64;
    switch (name) {
      case "booster_slot":
      case "booster_slot_locked": {
        size = 72;
        const locked = name === "booster_slot_locked";
        g.fillStyle(0x67382b, 0.5).fillRoundedRect(3, 6, 66, 65, 15);
        g.fillStyle(locked ? 0xb4947e : 0xffdc9b).fillRoundedRect(3, 2, 66, 65, 15);
        g.lineStyle(2, 0x915a3c).strokeRoundedRect(3, 2, 66, 65, 15);
        g.lineStyle(1, 0xfff2d3).strokeRoundedRect(7, 6, 58, 57, 12);
        if (locked) {
          g.lineStyle(3, 0xfff4de).strokeRoundedRect(29, 23, 14, 17, 5);
          g.fillStyle(0xfff4de).fillRoundedRect(25, 32, 22, 17, 3);
          g.fillStyle(0x82543e).fillCircle(36, 39, 2).fillRect(35, 40, 2, 4);
        }
        break;
      }
      case "booster_count_badge":
        size = 24;
        g.fillStyle(0x62372c).fillCircle(12, 12, 12);
        g.lineStyle(1.5, 0xffddb1).strokeCircle(12, 12, 10.5);
        break;
      case "booster_rocket":
        g.fillStyle(0x9f3344).fillCircle(32, 32, 30);
        rocket(g);
        break;
      case "rocket_fly":
        rocket(g);
        break;
      case "booster_freeze":
        g.fillStyle(0x2a7dab).fillCircle(32, 32, 30);
        snowflake(g, 0xe5fbff, 22);
        break;
      case "snowflake_big":
        snowflake(g, 0xe5fbff, 28);
        break;
      case "booster_grinch":
        g.fillStyle(0x416a35).fillCircle(32, 32, 30);
        grinch(g, false);
        break;
      case "grinch_run":
      case "grinch_grab":
        grinch(g, name === "grinch_grab");
        break;
      case "ice_corner":
        g.fillStyle(0xa4e9ff, 0.75).fillPoints([
          { x: 0, y: 0 }, { x: 64, y: 0 }, { x: 43, y: 14 }, { x: 35, y: 8 },
          { x: 24, y: 29 }, { x: 14, y: 22 }, { x: 0, y: 64 },
        ], true);
        g.lineStyle(2, 0xe5fbff).lineBetween(1, 2, 32, 16).lineBetween(3, 3, 12, 37);
        break;
      case "spark":
        g.fillStyle(0xffd76c).fillEllipse(32, 32, 12, 60).fillEllipse(32, 32, 60, 12);
        g.fillStyle(0xfff8e0).fillCircle(32, 32, 7);
        break;
      case "smoke":
        g.fillStyle(0x847286, 0.85).fillCircle(22, 36, 18).fillCircle(39, 34, 21).fillCircle(32, 21, 15);
        break;
    }
    g.generateTexture(key, size, size);
    g.destroy();
  }
  return { key, frame: "__BASE" };
}

export class BoosterBar {
  private readonly slots: Slot[] = [];
  private readonly effects: Partial<Record<Effect, Emitter>> = {};
  private readonly picker: Phaser.GameObjects.GameObject[] = [];
  private selection?: "rocket" | "grinch";
  private pulse?: Phaser.Tweens.Tween;
  private freezeTimer?: Phaser.Time.TimerEvent;
  private shattering = false;

  constructor(private readonly scene: Phaser.Scene, private readonly meta: MenuMeta, private readonly play: BoosterBoard,
    unlocked: Record<BoosterKind, boolean>, justUnlocked: boolean) {
    const next = BOOSTER_KINDS.find(kind => !unlocked[kind]);
    const visible = BOOSTER_KINDS.filter(kind => unlocked[kind] || kind === next);
    visible.forEach((kind, index) => {
      const x = WIDTH / 2 + (index - (visible.length - 1) / 2) * 88;
      const face = this.image(x, BAR_Y, unlocked[kind] ? "booster_slot" : "booster_slot_locked", SLOT);
      const slot: Slot = { kind, face };
      this.slots.push(slot);
      if (!unlocked[kind]) { face.setAlpha(0.74); return; }
      slot.icon = this.image(x - 1, BAR_Y - 2, `booster_${kind}`, 49);
      slot.badge = this.image(x + 24, BAR_Y - 22, "booster_count_badge", 24);
      slot.count = label(scene, x + 24, BAR_Y - 22, "", 14, "#fff7e2").setDepth(FX_DEPTH);
      this.tapZone(x, BAR_Y, SLOT, () => this.tap(slot));
    });
    this.refreshCounts();
    if (justUnlocked) this.toast();

    const cancelEmpty = (_pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!over.length) this.cancelSelection();
    };
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, cancelEmpty);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.input.off(Phaser.Input.Events.POINTER_DOWN, cancelEmpty);
    });
  }

  get frozen(): boolean { return this.freezeTimer !== undefined; }

  suspend(hidden: boolean, dialog: boolean): void {
    if (this.freezeTimer) this.freezeTimer.paused = hidden || dialog;
    for (const name of Object.keys(this.effects) as Effect[]) {
      const emitter = this.effects[name];
      if (hidden || (dialog && name === "snowflake_big")) emitter?.pause();
      else emitter?.resume();
    }
  }

  cancelSelection(): void {
    if (!this.selection) return;
    this.selection = undefined;
    this.pulse?.remove();
    this.pulse = undefined;
    this.play.board.layer.setAlpha(1);
    for (const slot of this.slots) slot.face.clearTint();
    for (const image of this.play.board.gifts.values()) image.setScale(GIFT_SCALE);
    for (const object of this.picker) object.destroy();
    this.picker.length = 0;
  }

  pickGift(id: number): boolean {
    if (!this.selection) return false;
    if (this.selection === "rocket" && this.play.canUse()) {
      const slot = this.slots.find(({ kind }) => kind === "rocket")!;
      const image = this.play.board.gifts.get(id);
      const gift = this.play.state().gifts.find(gift => gift.id === id && !gift.delivered);
      if (image && gift) this.launchRocket(slot, image, id, gift.color);
    }
    return true;
  }

  private tap(slot: Slot): void {
    if (!this.play.canUse()) return;
    const { kind } = slot;
    if (this.selection === kind) { this.cancelSelection(); return; }
    if (this.frozen || this.shattering || !this.meta.getBoosters()[kind]) return;
    if (kind === "freeze" && !this.play.timed) return;
    this.cancelSelection();
    if (kind === "freeze") {
      if (this.spend(kind)) this.freeze();
      return;
    }
    audio.play("ui_tap");
    this.selection = kind;
    slot.face.setTint(0xffd778);
    if (kind === "rocket") {
      this.play.board.layer.setAlpha(0.81);
      if (!this.play.reduceMotion) this.pulse = this.scene.tweens.add({
        targets: [...this.play.board.gifts.values()], scale: GIFT_SCALE * 1.045,
        duration: 400, yoyo: true, repeat: -1, ease: "Sine.InOut",
      });
    } else this.showColors();
  }

  private showColors(): void {
    const colors = [...new Set(this.play.state().gifts.filter(gift => !gift.delivered).map(gift => gift.color))].sort();
    colors.forEach((giftColor, index) => {
      const x = WIDTH / 2 + (index - (colors.length - 1) / 2) * SLOT;
      const face = this.scene.add.circle(x, PICKER_Y, 25, color(palette(this.scene).giftColors[giftColor]))
        .setStrokeStyle(2, 0xffedc2).setDepth(FX_DEPTH);
      const icon = sprite(this.scene, `gift-${giftColor}`, x, PICKER_Y).setDisplaySize(39, 39).setDepth(FX_DEPTH);
      const hit = this.tapZone(x, PICKER_Y, SLOT, () => this.launchGrinch(giftColor));
      this.picker.push(face, icon, hit);
    });
  }

  private tapZone(x: number, y: number, size: number, run: () => void): Phaser.GameObjects.Zone {
    const zone = this.scene.add.zone(x, y, size, size).setDepth(FX_DEPTH).setInteractive({ useHandCursor: true });
    const { GAMEOBJECT_POINTER_DOWN, GAMEOBJECT_POINTER_OUT, GAMEOBJECT_POINTER_UP } = Phaser.Input.Events;
    let held: number | undefined;
    zone.on(GAMEOBJECT_POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      if (this.play.canUse() && (pointer.wasTouch || pointer.button === 0)) held = pointer.id;
    });
    zone.on(GAMEOBJECT_POINTER_UP, (pointer: Phaser.Input.Pointer) => {
      if (held !== pointer.id) return;
      held = undefined;
      if (!pointer.wasCanceled) run();
    });
    zone.on(GAMEOBJECT_POINTER_OUT, (pointer: Phaser.Input.Pointer) => {
      if (held === pointer.id) held = undefined;
    });
    return zone;
  }

  private spend(kind: BoosterKind): boolean {
    if (!this.play.settleTime() || !this.meta.useBooster(kind)) return false;
    this.cancelSelection();
    this.refreshCounts();
    audio.play("booster");
    return true;
  }

  private launchRocket(slot: Slot, gift: Parcel, id: number, giftColor: GiftColor): void {
    if (!this.spend("rocket")) return;
    const result = this.play.remove([id]);
    const { layer } = this.play.board;
    const startX = slot.face.x;
    const endX = layer.x + (gift.x + gift.displayWidth / 2) * layer.scaleX;
    const endY = layer.y + (gift.y + gift.displayHeight / 2) * layer.scaleY;
    const launcher = this.image(startX, BAR_Y, "rocket_fly", 47);
    const smoke = this.effect("smoke");
    const spark = this.effect("spark");
    let nextPuff = 0;
    const bend = endX > startX ? -126 : 126;
    this.scene.tweens.addCounter({
      from: 0, to: 1, duration: this.play.reduceMotion ? 110 : 440, ease: "Quad.In",
      onUpdate: tween => {
        const progress = tween.getValue() ?? 0;
        const dx = endX - startX + bend * (1 - 2 * progress);
        launcher.setPosition(Phaser.Math.Linear(startX, endX, progress) + bend * progress * (1 - progress),
          Phaser.Math.Linear(BAR_Y, endY, progress));
        const angle = Math.atan2(endY - BAR_Y, dx);
        launcher.setRotation(angle + Math.PI / 2);
        if (!this.play.reduceMotion && progress >= nextPuff) {
          smoke.explode(2, launcher.x - Math.cos(angle) * 17, launcher.y - Math.sin(angle) * 17);
          nextPuff += 0.12;
        }
      },
      onComplete: () => {
        launcher.destroy();
        gift.setVisible(false);
        spark.explode(18, endX, endY);
        if (!this.play.reduceMotion) this.scene.cameras.main.shake(80, 0.008);
        this.play.finish(result, [giftColor]);
      },
    });
  }

  private launchGrinch(giftColor: GiftColor): void {
    if (this.selection !== "grinch" || !this.play.canUse()) return;
    const ids = giftsOfColor(this.play.state(), giftColor);
    if (!ids.length || !this.spend("grinch")) return;
    const result = this.play.remove(ids);
    const { board, reduceMotion } = this.play;
    const { layer } = board;
    const stashX = WIDTH * 0.58;
    const stashY = Phaser.Math.Clamp(layer.y + 95 * layer.scaleY, 225, 445);
    const footY = stashY + 30;
    const actor = this.image(-45, footY, "grinch_run", 84).setOrigin(0.5, 0.95);
    const size = actor.scale;
    const spark = this.effect("spark");
    this.scene.tweens.add({
      targets: actor, x: stashX, duration: reduceMotion ? 100 : 400, ease: "Sine.Out",
      onUpdate: reduceMotion ? undefined : tween => { actor.y = footY - Math.abs(Math.sin(tween.progress * Math.PI * 4)) * 3; },
      onComplete: () => {
        actor.y = footY;
        this.setFrame(actor, "grinch_grab", 84);
        const sackX = stashX - actor.displayWidth * 0.24;
        const sackY = actor.y - actor.displayHeight * 0.46;
        const gifts = result.giftIds.map(id => board.gifts.get(id)!).filter(Boolean);
        for (const gift of gifts) {
          layer.bringToTop(gift);
          gift.setOrigin(0.5).setPosition(gift.x + gift.displayWidth / 2, gift.y + gift.displayHeight / 2);
        }
        this.scene.tweens.add({
          targets: gifts, x: (sackX - layer.x) / layer.scaleX, y: (sackY - layer.y) / layer.scaleY,
          scale: GIFT_SCALE * 0.08, angle: reduceMotion ? 0 : 300, ease: "Cubic.InOut",
          duration: reduceMotion ? 100 : 385,
          onComplete: () => {
            for (const gift of gifts) gift.setVisible(false);
            spark.explode(18, sackX, sackY);
            this.setFrame(actor, "grinch_run", 84);
            if (!reduceMotion) {
              audio.play("booster_laugh");
              this.scene.tweens.add({ targets: actor, scaleX: size * 1.12, scaleY: actor.scaleY * 0.88,
                duration: 90, yoyo: true, repeat: 1, ease: "Sine.InOut" });
            }
            this.scene.tweens.add({
              targets: actor, x: WIDTH + 48, duration: reduceMotion ? 100 : 420, ease: "Quad.In",
              onComplete: () => { actor.destroy(); this.play.finish(result, [giftColor]); },
            });
          },
        });
      },
    });
  }

  private freeze(): void {
    const { scene, play } = this;
    const { timer, timerSlot } = play;
    const ice = scene.add.rectangle(timerSlot.x + 48, timer.y + 1, 88, 35, 0xa6e8fc, 0.95)
      .setStrokeStyle(2, 0xe8fbff);
    scene.children.moveBelow(ice, timer);
    timerSlot.setTint(0xb2e9ff);
    const flake = this.image(timer.x + 47, timer.y - 13, "snowflake_big", 45);
    const countdown = label(scene, flake.x, flake.y, String(ICE_SECONDS), 16, "#174461").setDepth(FX_DEPTH);
    const corners = [
      this.image(38, 38, "ice_corner", 82), this.image(WIDTH - 38, 38, "ice_corner", 82).setFlipX(true),
      this.image(38, HEIGHT - 38, "ice_corner", 82).setFlipY(true),
      this.image(WIDTH - 38, HEIGHT - 38, "ice_corner", 82).setFlip(true, true),
    ];
    if (!play.reduceMotion) {
      for (const corner of corners) corner.setAlpha(0);
      scene.tweens.add({ targets: corners, alpha: 0.85, duration: 195, ease: "Sine.Out" });
      const scale = flake.scale;
      flake.setScale(scale * 0.35);
      scene.tweens.add({ targets: flake, scale, duration: 270, ease: "Back.Out" });
    }
    const flakes = this.effect("snowflake_big");
    const drift = () => {
      flakes.explode(4, WIDTH * 0.22, 35);
      flakes.explode(4, WIDTH * 0.78, 35);
    };
    drift();
    let left = ICE_SECONDS;
    this.freezeTimer = scene.time.addEvent({
      delay: 1000, repeat: ICE_SECONDS - 1,
      callback: () => {
        left--;
        if (left > 0) { countdown.setText(String(left)); drift(); return; }
        this.freezeTimer = undefined;
        this.shattering = true;
        play.resumeClock();
        timerSlot.clearTint();
        ice.destroy();
        countdown.destroy();
        flakes.explode(12, flake.x, flake.y);
        scene.tweens.add({
          targets: [flake, ...corners], alpha: 0, duration: 205, ease: "Cubic.Out",
          onComplete: () => {
            this.shattering = false;
            flake.destroy();
            for (const corner of corners) corner.destroy();
          },
        });
      },
    });
  }

  private effect(name: Effect): Emitter {
    const existing = this.effects[name];
    if (existing) return existing;
    const { key, frame } = frameFor(this.scene, name);
    const { cap, size, lifespan, speed, gravityY } = FX[name];
    const scale = size / this.scene.textures.getFrame(key, frame).width;
    return this.effects[name] = this.scene.add.particles(0, 0, key, {
      frame, emitting: false, reserve: cap, maxParticles: cap, maxAliveParticles: cap, lifespan, gravityY,
      speed: { min: speed / 3, max: speed }, scale, alpha: { start: 0.9, end: 0 },
      angle: name === "snowflake_big" ? { min: 30, max: 150 } : { min: 0, max: 360 },
    }).setDepth(FX_DEPTH + 1);
  }

  private refreshCounts(): void {
    const counts = this.meta.getBoosters();
    for (const slot of this.slots) {
      if (!slot.count) continue;
      const count = counts[slot.kind];
      fitText(slot.count.setText(count > 99 ? "99+" : String(count)), 23, 9);
      slot.icon?.setAlpha(count > 0 ? 1 : 0.47);
    }
  }

  private image(x: number, y: number, name: string, size: number): Image {
    const { key, frame } = frameFor(this.scene, name);
    const image = this.scene.add.image(x, y, key, frame).setDepth(FX_DEPTH);
    return image.setScale(size / Math.max(image.width, image.height));
  }

  private setFrame(image: Image, name: string, size: number): void {
    const { key, frame } = frameFor(this.scene, name);
    image.setTexture(key, frame).setScale(size / Math.max(image.width, image.height));
  }

  private toast(): void {
    const text = label(this.scene, WIDTH / 2, 133, t("booster.unlocked"), 17, "#572c24")
      .setBackgroundColor("#ffe5b3").setPadding(11, 5, 11, 5).setDepth(FX_DEPTH + 2);
    this.scene.tweens.add({ targets: text, alpha: 0, delay: 1750, duration: 220, onComplete: () => text.destroy() });
  }
}
