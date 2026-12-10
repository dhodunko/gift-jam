import type Phaser from "phaser";
import { clampScroll, FRAME_MS, inertiaDecay, inertiaStep, isScrollDrag, rubberBand, unbandScroll } from "./scrollMath";

const SAMPLE_WINDOW = 100;
const SAMPLE_COUNT = 64;
const SPRING_MS = 250;
type HitTarget = Phaser.GameObjects.Zone;
type Motion = "wheel" | "inertia" | "spring";

interface Viewport {
  x: number;
  y: number;
  width: number;
  height: number;
  contentHeight: number;
  reduceMotion?: () => boolean;
  thumbMinHeight?: number;
  thumbGap?: number;
}

export class ScrollArea {
  private readonly max: number;
  private readonly top: number;
  private readonly viewport: HitTarget;
  private readonly clip?: Phaser.GameObjects.Graphics;
  private readonly thumb?: Phaser.GameObjects.Graphics;
  private readonly thumbTravel: number;
  private readonly unbind: (() => void)[] = [];
  private readonly sampleTimes = new Float64Array(SAMPLE_COUNT);
  private readonly sampleOffsets = new Float64Array(SAMPLE_COUNT);
  private sampleIndex = 0;
  private samples = 0;
  private position = 0;
  private target = 0;
  private velocity = 0;
  private motion?: Motion;
  private springFrom = 0;
  private springTime = 0;
  private pointer?: Phaser.Input.Pointer;
  private pending?: HitTarget;
  private startX = 0;
  private startY = 0;
  private startOffset = 0;
  private dragging = false;

  // The host is a stationary container. The content can be its child or a separate display-list entry.
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly content: Phaser.GameObjects.Container,
    host: Phaser.GameObjects.Container,
    private readonly bounds: Viewport,
  ) {
    const { x, y, width, height, contentHeight, thumbMinHeight = 16, thumbGap = 5 } = bounds;
    this.max = Math.max(0, contentHeight - height);
    this.top = y + (content.parentContainer ? 0 : host.y);
    this.viewport = scene.add.zone(x, y + height / 2, width, height)
      .setScrollFactor(host.scrollFactorX, host.scrollFactorY).setInteractive();
    if (content.parentContainer === host) host.addAt(this.viewport, host.getIndex(content));
    else host.add(this.viewport);
    this.bind(this.viewport);
    this.thumbTravel = 0;
    if (this.max > 0) {
      this.clip = scene.make.graphics({ x: host.x, y: host.y }, false)
        .setScrollFactor(host.scrollFactorX, host.scrollFactorY)
        .fillStyle(0xffffff).fillRect(x - width / 2, y, width, height);
      content.setMask(this.clip.createGeometryMask());
      const thumbHeight = Math.min(height, Math.max(thumbMinHeight, height ** 2 / contentHeight));
      this.thumbTravel = height - thumbHeight;
      this.thumb = scene.add.graphics().fillStyle(0xc18045)
        .fillRoundedRect(x + width / 2 + thumbGap, 0, 4, thumbHeight, 2);
      host.add(this.thumb);
    }
    this.paint(true);
    scene.input.on("pointermove", this.move);
    scene.input.on("pointerup", this.releaseOutside);
    scene.input.on("pointerupoutside", this.releaseOutside);
    scene.game.events.on("hidden", this.reset);
    scene.game.events.on("blur", this.reset);
    scene.events.once("shutdown", this.destroy).once("destroy", this.destroy);
  }

  get offset(): number {
    return this.top - this.content.y;
  }

  reveal(top: number, bottom: number): void {
    this.resetGesture();
    this.position = clampScroll(Math.min(top, Math.max(bottom - this.bounds.height, this.position)), this.max);
    this.settle();
  }

  scrollBy(distance: number): void {
    if (!distance || !this.max || this.pointer?.primaryDown) return;
    this.target = clampScroll((this.motion === "wheel" ? this.target : this.position) + distance, this.max);
    if (this.bounds.reduceMotion?.()) {
      this.position = this.target;
      this.settle();
    } else if (this.target !== this.position) this.startMotion("wheel");
    else this.settle();
  }

  bind(hit: HitTarget, onTap?: () => void, onPress?: () => void): void {
    const down = (pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      if (!pointer.wasTouch && pointer.button !== 0) return;
      if (this.pointer && this.pointer !== pointer && this.pointer.primaryDown) return;
      // Input can be disabled during rotation, swallowing the previous release.
      this.resetGesture();
      this.stopMotion();
      this.pointer = pointer;
      this.startX = pointer.x;
      this.startY = pointer.y;
      this.startOffset = this.max ? unbandScroll(this.position, this.max, this.bounds.height) : 0;
      this.samples = 0;
      this.record(pointer);
      if (onTap) this.pending = hit;
      onPress?.();
    };
    const up = (pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      if (this.release(pointer, hit)) onTap?.();
    };
    const out = (pointer: Phaser.Input.Pointer) => {
      if (pointer === this.pointer && this.pending === hit) this.pending = undefined;
    };
    const wheel = (pointer: Phaser.Input.Pointer, _dx: number, dy: number, _dz: number, event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      const mode = (pointer.event as WheelEvent).deltaMode;
      const units = this.scene.scale.displayScale.y / this.scene.cameras.main.zoomY;
      this.scrollBy(dy * (mode === 2 ? this.bounds.height : units * (mode === 1 ? 16 : 1)));
    };
    hit.on("pointerdown", down).on("pointerup", up).on("pointerout", out).on("wheel", wheel);
    this.unbind.push(() => hit.off("pointerdown", down).off("pointerup", up).off("pointerout", out).off("wheel", wheel));
  }

  destroy = (): void => {
    if (!this.unbind.length) return;
    this.stopMotion();
    const { scene, content } = this;
    scene.input.off("pointermove", this.move).off("pointerup", this.releaseOutside).off("pointerupoutside", this.releaseOutside);
    scene.game.events.off("hidden", this.reset).off("blur", this.reset);
    scene.events.off("shutdown", this.destroy).off("destroy", this.destroy);
    for (const unbind of this.unbind) unbind();
    this.unbind.length = 0;
    if (this.clip) {
      content.clearMask(true);
      this.clip.destroy();
    }
    this.thumb?.destroy();
    this.viewport.destroy();
  };

  private paint(idle = false): void {
    const y = this.top - this.position;
    this.content.y = idle ? Math.round(y) : y;
    if (this.thumb) {
      this.thumb.y = this.bounds.y + this.thumbTravel * clampScroll(this.position, this.max) / this.max;
    }
  }

  private settle(): void {
    this.stopMotion();
    this.position = clampScroll(this.position, this.max);
    this.paint(true);
  }

  private resetGesture(): void {
    this.pointer = undefined;
    this.pending = undefined;
    this.dragging = false;
  }

  private reset = (): void => {
    this.resetGesture();
    this.settle();
  };

  private move = (pointer: Phaser.Input.Pointer): void => {
    if (pointer === this.pointer && pointer.primaryDown) this.track(pointer);
  };

  private track(pointer: Phaser.Input.Pointer): void {
    const dy = pointer.y - this.startY;
    const { displayScale } = this.scene.scale;
    if (!this.dragging && isScrollDrag((pointer.x - this.startX) / displayScale.x, dy / displayScale.y)) {
      this.dragging = true;
      this.pending = undefined;
    }
    if (!this.dragging || !this.max) return;
    const offset = this.startOffset - dy / this.scene.cameras.main.zoomY;
    this.position = this.bounds.reduceMotion?.() ? clampScroll(offset, this.max) :
      rubberBand(offset, this.max, this.bounds.height);
    this.record(pointer);
    this.paint();
  }

  private record(pointer: Phaser.Input.Pointer): void {
    this.sampleIndex = (this.sampleIndex + 1) % SAMPLE_COUNT;
    this.samples = Math.min(this.samples + 1, SAMPLE_COUNT);
    this.sampleTimes[this.sampleIndex] = pointer.event.timeStamp;
    this.sampleOffsets[this.sampleIndex] = this.position;
  }

  private releaseVelocity(): number {
    const end = this.sampleTimes[this.sampleIndex];
    let newer = this.sampleIndex;
    let older = newer;
    for (let i = 1; i < this.samples; i++) {
      older = (this.sampleIndex - i + SAMPLE_COUNT) % SAMPLE_COUNT;
      if (end - this.sampleTimes[older] >= SAMPLE_WINDOW) break;
      newer = older;
    }
    const duration = end - this.sampleTimes[older];
    if (duration <= 0) return 0;
    let start = this.sampleOffsets[older];
    if (duration > SAMPLE_WINDOW && newer !== older) {
      const weight = (duration - SAMPLE_WINDOW) / (this.sampleTimes[newer] - this.sampleTimes[older]);
      start += (this.sampleOffsets[newer] - start) * weight;
    }
    return Math.max(-3, Math.min(3, (this.position - start) / Math.min(duration, SAMPLE_WINDOW)));
  }

  private releaseOutside = (pointer: Phaser.Input.Pointer): void => { this.release(pointer); };

  private release(pointer: Phaser.Input.Pointer, hit?: HitTarget): boolean {
    if (pointer !== this.pointer || pointer.primaryDown) return false;
    if (!pointer.wasCanceled) this.track(pointer);
    const tapped = !pointer.wasCanceled && hit !== undefined && hit === this.pending;
    const dragged = this.dragging;
    this.resetGesture();
    if (this.position < 0 || this.position > this.max) this.spring();
    else if (dragged && this.max && !pointer.wasCanceled) {
      this.velocity = this.releaseVelocity();
      if (Math.abs(this.velocity) > 0.02) this.startMotion("inertia");
      else this.settle();
    } else this.settle();
    return tapped;
  }

  private startMotion(motion: Motion): void {
    if (!this.motion) this.scene.events.on("update", this.update);
    this.motion = motion;
  }

  private stopMotion(): void {
    if (this.motion) this.scene.events.off("update", this.update);
    this.motion = undefined;
  }

  private spring(): void {
    if (this.bounds.reduceMotion?.()) {
      this.settle();
      return;
    }
    this.springFrom = this.position;
    this.springTime = 0;
    this.target = clampScroll(this.position, this.max);
    this.startMotion("spring");
  }

  private update = (_time: number, dt: number): void => {
    const reduced = this.bounds.reduceMotion?.() ?? false;
    if (this.motion === "wheel") {
      this.position += (this.target - this.position) * (1 - 0.82 ** (dt / FRAME_MS));
      if (Math.abs(this.target - this.position) < 0.5) {
        this.position = this.target;
        this.settle();
        return;
      }
    } else if (this.motion === "inertia") {
      const decay = inertiaDecay(dt, reduced);
      this.position = inertiaStep(this.position, this.velocity, decay, reduced);
      this.velocity *= decay;
      if (this.position < 0 || this.position > this.max) {
        if (reduced) {
          this.settle();
          return;
        }
        this.position = rubberBand(this.position, this.max, this.bounds.height);
        this.spring();
      } else if (Math.abs(this.velocity) <= 0.02) {
        this.settle();
        return;
      }
    } else if (this.motion === "spring") {
      this.springTime += dt;
      if (reduced || this.springTime >= SPRING_MS) {
        this.position = this.target;
        this.settle();
        return;
      }
      this.position = this.target + (this.springFrom - this.target) * (1 - this.springTime / SPRING_MS) ** 3;
    }
    this.paint();
  };
}
