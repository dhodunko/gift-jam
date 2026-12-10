import { EventEmitter } from "eventemitter3";
import { describe, expect, it, vi } from "vitest";
import { BoosterBar } from "./boosters";
import { GameStatus, GiftColor } from "../shared/types";
import economy from "../meta/economy.json";

vi.mock("phaser", () => ({
  default: {
    Scenes: { Events: { SHUTDOWN: "shutdown" } },
    Input: { Events: { POINTER_DOWN: "down", GAMEOBJECT_POINTER_DOWN: "down", GAMEOBJECT_POINTER_UP: "up", GAMEOBJECT_POINTER_OUT: "out" } },
    Math: { Clamp: (n: number, low: number, high: number) => Math.min(high, Math.max(n, low)) },
  },
}));
vi.mock("./presentation", () => ({
  label: () => new Display(), sprite: () => new Display(),
  color: () => 0, palette: () => ({ giftColors: ["red", "blue"] }),
}));
vi.mock("../i18n/fitText", () => ({ fitText: vi.fn() }));
vi.mock("./audio/AudioBus", () => ({ audio: { play: vi.fn() } }));

class Display extends EventEmitter {
  width = 64;
  height = 64;
  scaleX = 1;
  scaleY = 1;
  constructor(readonly x = 0, readonly y = 0) { super(); }
  setDepth() { return this; }
  setScale() { return this; }
  setAlpha() { return this; }
  setInteractive() { return this; }
  setText() { return this; }
  setTint() { return this; }
  clearTint() { return this; }
  setStrokeStyle() { return this; }
  setDisplaySize() { return this; }
  setVisible() { return this; }
  setOrigin() { return this; }
  setFlipX() { return this; }
  setFlipY() { return this; }
  setFlip() { return this; }
  explode() {}
  pause() {}
  resume() {}
  destroy() { this.removeAllListeners(); }
}

function setup() {
  const zones: Display[] = [];
  const finish = vi.fn();
  const timers: { paused: boolean; remaining: number; callback(): void }[] = [];
  const tweens: { onComplete?: () => void }[] = [];
  const enqueue = (tween: typeof tweens[number]) => tweens.push(tween);
  const scene = {
    events: new EventEmitter(), input: new EventEmitter(),
    textures: { exists: () => true, get: () => ({ has: () => true }), getFrame: () => ({ width: 64 }) },
    children: { moveBelow: vi.fn() },
    tweens: { add: enqueue, addCounter: enqueue },
    add: {
      image: (x: number, y: number) => new Display(x, y), rectangle: () => new Display(),
      particles: () => new Display(), circle: () => new Display(),
      zone: () => { const zone = new Display(); zones.push(zone); return zone; },
    },
    time: {
      paused: false,
      addEvent: ({ repeat, callback }: { repeat: number; callback(): void }) => {
        const timer = { paused: false, remaining: repeat + 1, callback };
        timers.push(timer);
        return timer;
      },
    },
  };
  const tick = (seconds: number) => {
    for (let i = 0; i < seconds; i++) {
      for (const timer of timers) {
        if (scene.time.paused || timer.paused || timer.remaining === 0) continue;
        timer.remaining--;
        timer.callback();
      }
    }
  };
  const tap = (index: number) => {
    const pointer = { id: 1, button: 0 };
    zones[index].emit("down", pointer);
    zones[index].emit("up", pointer);
  };
  const gifts = [GiftColor.Red, GiftColor.Blue, GiftColor.Red, GiftColor.Red].map((color, i) =>
    ({ color, id: i + 1, delivered: i === 3, x: i, y: 0, w: 1, h: 1 }));
  const meta = { getBoosters: () => ({ rocket: 2, grinch: 2, freeze: 2 }), useBooster: vi.fn(() => true) };
  const play = {
    board: { gifts: new Map(gifts.map(gift => [gift.id, new Display()])), layer: new Display() },
    timer: new Display(), timerSlot: new Display(), timed: true, reduceMotion: true,
    canUse: () => true, settleTime: vi.fn(() => true), resumeClock: vi.fn(),
    state: () => ({ gifts, status: GameStatus.Playing }),
    remove: vi.fn((ids: number[]) => ({ giftIds: ids })), finish,
  };
  type Ports = ConstructorParameters<typeof BoosterBar>;
  const bar = new BoosterBar(scene as unknown as Ports[0], meta as unknown as Ports[1], play as unknown as Ports[2],
    { rocket: true, freeze: true, grinch: true }, false);
  return { bar, scene, play, meta, tap, tick, tweens };
}

describe("booster controls", () => {
  it("resumes the level clock once after five active freeze seconds across a dialog and hidden tab", () => {
    const { bar, scene, play, meta, tap, tick } = setup();
    tap(1);
    expect(bar.frozen).toBe(true);
    tap(1);
    tick(1);
    bar.suspend(false, true);
    tick(6);
    // watchScene pauses the whole Phaser clock when the tab is hidden.
    scene.time.paused = true;
    bar.suspend(true, false);
    tick(6);
    scene.time.paused = false;
    bar.suspend(false, false);
    tick(economy.boosters.freezeSeconds - 2);
    expect(bar.frozen).toBe(true);
    expect(play.resumeClock).not.toHaveBeenCalled();
    tick(3);
    expect(bar.frozen).toBe(false);
    expect(play.resumeClock).toHaveBeenCalledTimes(1);
    expect(meta.useBooster.mock.calls).toEqual([["freeze"]]);
  });

  it("spends a rocket only on a live target before timeout and finishes after impact", () => {
    const { bar, play, meta, tap, tweens } = setup();
    tap(0);
    expect(bar.pickGift(4)).toBe(true);
    play.settleTime.mockReturnValueOnce(false);
    expect(bar.pickGift(1)).toBe(true);
    expect(meta.useBooster).not.toHaveBeenCalled();
    tap(0);
    expect(bar.pickGift(1)).toBe(false);
    tap(0);
    expect(bar.pickGift(1)).toBe(true);
    expect(meta.useBooster.mock.calls).toEqual([["rocket"]]);
    expect(play.remove.mock.calls).toEqual([[[1]]]);
    expect(play.finish).not.toHaveBeenCalled();
    tweens[0].onComplete?.();
    expect(play.finish).toHaveBeenCalledWith({ giftIds: [1] }, [GiftColor.Red]);
  });

  it("spends one grinch on all visible gifts of the selected colour", () => {
    const { bar, play, meta, tap } = setup();
    tap(2);
    expect(bar.pickGift(2)).toBe(true);
    expect(meta.useBooster).not.toHaveBeenCalled();
    tap(3);
    expect(meta.useBooster.mock.calls).toEqual([["grinch"]]);
    expect(play.remove.mock.calls).toEqual([[[1, 3]]]);
    expect(bar.pickGift(2)).toBe(false);
  });
});
