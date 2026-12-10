import Phaser from "phaser";
import type { Popup } from "./ports";

type Guard = <Args extends unknown[]>(action: (...args: Args) => void) => (...args: Args) => void;

interface DialogStep { popup?: Popup }

export class DialogFlow {
  private current?: DialogStep;

  constructor(private readonly changed: () => void = () => {}) {}

  get busy(): boolean { return this.current !== undefined; }

  close(): void {
    const current = this.current;
    this.current = undefined;
    current?.popup?.close();
    this.changed();
  }

  show(build: (once: Guard, live: Guard) => Popup): void {
    const step = this.begin();
    const once: Guard = action => this.once(step, action);
    const live: Guard = action => (...args) => {
      if (this.current === step) action(...args);
    };
    const popup = build(once, live);
    if (this.current === step) step.popup = popup;
    else popup.close();
  }

  wait<T>(start: (done: (result: T) => void) => void, done: (result: T) => void): void {
    const step = this.begin();
    start(this.once(step, done));
  }

  private begin(): DialogStep {
    this.close();
    const step: DialogStep = {};
    this.current = step;
    this.changed();
    return step;
  }

  private once<Args extends unknown[]>(step: DialogStep, action: (...args: Args) => void) {
    return (...args: Args) => {
      if (this.current !== step) return;
      this.close();
      action(...args);
    };
  }
}

export function watchScene(
  scene: Phaser.Scene,
  onSuspended: (suspended: boolean) => void,
  layout?: () => void,
): void {
  let blurred = !document.hasFocus();
  let suspended: boolean | undefined;
  let pausedAt: number | undefined;
  const refresh = () => {
    const inactive = document.hidden || blurred;
    if (inactive === suspended) return;
    suspended = inactive;
    scene.input.enabled = !inactive;
    scene.time.paused = inactive;
    if (inactive) {
      pausedAt = Date.now();
      scene.tweens.pauseAll();
    } else {
      if (pausedAt !== undefined) {
        // TweenManager measures wall time independently from the scene clock.
        const pausedFor = Math.max(0, Date.now() - pausedAt);
        scene.tweens.startTime += pausedFor;
        scene.tweens.prevTime += pausedFor;
        pausedAt = undefined;
      }
      scene.tweens.resumeAll();
    }
    onSuspended(inactive);
  };
  const blur = () => { blurred = true; refresh(); };
  const focus = () => { blurred = false; refresh(); };
  const orientation = () => scene.scale.refresh();
  const screenOrientation = window.screen.orientation;
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("blur", blur);
  window.addEventListener("focus", focus);
  if (layout) scene.scale.on(Phaser.Scale.Events.RESIZE, layout);
  if (screenOrientation) screenOrientation.addEventListener("change", orientation);
  else window.addEventListener("orientationchange", orientation);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    document.removeEventListener("visibilitychange", refresh);
    window.removeEventListener("blur", blur);
    window.removeEventListener("focus", focus);
    if (layout) scene.scale.off(Phaser.Scale.Events.RESIZE, layout);
    if (screenOrientation) screenOrientation.removeEventListener("change", orientation);
    else window.removeEventListener("orientationchange", orientation);
  });
  refresh();
}
