import Phaser from "phaser";
import { audio, listenForAudioGesture } from "./audio/AudioBus";
import { showRotatePrompt } from "../ui/rotatePrompt";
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
  listenForAudioGesture();
  // Start active: a page opened in a background/unfocused window must still finish loading.
  let blurred = false;
  let suspended: boolean | undefined;
  let pausedAt: number | undefined;
  let rotatePrompt: HTMLElement | undefined;
  const refresh = () => {
    // Rotate prompt only on touch phones/tablets; desktop keeps the letterboxed portrait canvas.
    const touchDevice = window.matchMedia?.("(pointer: coarse)").matches === true && navigator.maxTouchPoints > 0;
    const landscape = touchDevice && window.innerWidth > window.innerHeight;
    if (landscape) rotatePrompt ??= showRotatePrompt();
    else if (rotatePrompt) {
      rotatePrompt.remove();
      rotatePrompt = undefined;
    }
    const inactive = document.hidden || blurred || landscape;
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
    audio.setSuspended(inactive);
  };
  const blur = () => { blurred = true; refresh(); };
  const focus = () => { blurred = false; refresh(); };
  const orientation = () => {
    scene.scale.refresh();
    refresh();
  };
  const screenOrientation = window.screen.orientation;
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("blur", blur);
  window.addEventListener("focus", focus);
  window.addEventListener("resize", refresh);
  if (layout) scene.scale.on(Phaser.Scale.Events.RESIZE, layout);
  if (screenOrientation) screenOrientation.addEventListener("change", orientation);
  else window.addEventListener("orientationchange", orientation);
  const stop = () => {
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, stop);
    scene.events.off(Phaser.Scenes.Events.DESTROY, stop);
    document.removeEventListener("visibilitychange", refresh);
    window.removeEventListener("blur", blur);
    window.removeEventListener("focus", focus);
    window.removeEventListener("resize", refresh);
    rotatePrompt?.remove();
    if (layout) scene.scale.off(Phaser.Scale.Events.RESIZE, layout);
    if (screenOrientation) screenOrientation.removeEventListener("change", orientation);
    else window.removeEventListener("orientationchange", orientation);
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
  scene.events.once(Phaser.Scenes.Events.DESTROY, stop);
  refresh();
}
