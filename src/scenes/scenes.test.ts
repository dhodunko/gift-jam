import { EventEmitter } from "eventemitter3";
import type Phaser from "phaser";
import { describe, expect, it, vi } from "vitest";
import { GameEvent, GameStatus, GiftColor, Side } from "../shared/types";
import { fixturePorts } from "./fixtures";
import { exitFace } from "./geometry";
import { DialogFlow, watchScene } from "./sceneFlow";

vi.mock("phaser", () => ({
  default: { Scenes: { Events: { SHUTDOWN: "shutdown", DESTROY: "destroy" } }, Scale: { Events: { RESIZE: "resize" } } },
}));

describe("conveyor faces", () => {
  const exit = { id: 1, color: GiftColor.Red, side: Side.Top, offset: 1, width: 2 };

  it("anchors two lanes to their first inset face", () => {
    expect(exitFace(["", " ..", "...."], exit)).toBe(1);
    expect(exitFace([".", " ..", "...."], { ...exit, side: Side.Right, offset: 1, width: 1 })).toBe(2);
  });

  it("rejects holes, missing lanes and misaligned faces", () => {
    expect(exitFace([" .#", " .."], exit)).toBeUndefined();
    expect(exitFace([" .", " .."], exit)).toBeUndefined();
    expect(exitFace([" .", " ."], exit)).toBeUndefined();
  });

  it("uses the nearest island when scanning across a split board", () => {
    expect(exitFace(["..  .."], { ...exit, side: Side.Left, offset: 0, width: 1 })).toBe(0);
    expect(exitFace(["..  .."], { ...exit, side: Side.Right, offset: 0, width: 1 })).toBe(5);
  });
});

describe("dialog callbacks", () => {
  it("ignores duplicate actions and stale settings callbacks after a dialog change", () => {
    const dialogs = new DialogFlow();
    const firstClose = vi.fn();
    const secondClose = vi.fn();
    const change = vi.fn();
    let go!: () => void;
    let toggle!: (on: boolean) => void;
    dialogs.show((once, live) => {
      toggle = live(change);
      go = once(() => dialogs.show(() => ({ close: secondClose })));
      return { close: firstClose };
    });
    toggle(true);
    go();
    go();
    toggle(false);
    expect(change.mock.calls).toEqual([[true]]);
    expect(firstClose).toHaveBeenCalledTimes(1);
    expect(dialogs.busy).toBe(true);
    dialogs.close();
    expect(secondClose).toHaveBeenCalledTimes(1);
  });

  it("consumes a result once and drops late completions after teardown", () => {
    const dialogs = new DialogFlow();
    const grant = vi.fn();
    let complete!: (granted: boolean) => void;
    dialogs.wait<boolean>(done => { complete = done; }, grant);
    expect(dialogs.busy).toBe(true);
    complete(true);
    complete(true);
    expect(dialogs.busy).toBe(false);
    dialogs.wait<boolean>(done => { complete = done; }, grant);
    dialogs.close();
    complete(true);
    expect(grant.mock.calls).toEqual([[true]]);
  });
});

describe("isolated play loop fixture", () => {
  it("supports bumps, two deliveries and an untimed first clear", () => {
    const game = fixturePorts.createGame(fixturePorts.getLevel(1));
    const applied = vi.fn();
    const won = vi.fn();
    game.on(GameEvent.MoveApplied, applied);
    game.on(GameEvent.LevelWon, won);
    game.tick(600);
    const bump = game.apply({ giftId: 1, dx: 0, dy: 1 });
    expect(bump.blocked).toBe(true);
    expect(game.apply({ giftId: 1, dx: 1, dy: 0 }).exitId).toBe(1);
    expect(game.apply({ giftId: 2, dx: 0, dy: 1 }).exitId).toBe(2);
    expect(applied).toHaveBeenCalledTimes(3);
    expect(won).toHaveBeenCalledTimes(1);
    expect(game.state().status).toBe(GameStatus.Won);
  });

  it("loses at zero, revives the same game and creates independent retries", () => {
    const level = fixturePorts.getLevel(2);
    const game = fixturePorts.createGame(level);
    const lost = vi.fn();
    game.on(GameEvent.LevelLost, lost);
    expect(game.apply({ giftId: 2, dx: 1, dy: 0 })).toMatchObject({
      blocked: false, exitId: -1, from: { x: 1, y: 3 }, to: { x: 2, y: 3 },
    });
    game.tick(level.timeLimit + 7);
    game.tick(1);
    expect(lost).toHaveBeenCalledTimes(1);
    game.addTime(30);
    expect(game.state()).toMatchObject({ status: GameStatus.Playing, timeLeft: 30, moves: 1 });
    expect(fixturePorts.createGame(level).state()).toMatchObject({ timeLeft: level.timeLimit, moves: 0 });
  });
});

it.each(["shutdown", "destroy"])("suspends on blur and hide and detaches listeners on %s", endEvent => {
  const doc = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true });
  const orientation = new EventTarget();
  const win = Object.assign(new EventTarget(), { screen: { orientation } });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", win);
  const now = vi.spyOn(Date, "now").mockReturnValue(1000);
  const events = new EventEmitter();
  const scale = Object.assign(new EventEmitter(), { refresh: vi.fn(() => scale.emit("resize")) });
  const time = { paused: false };
  const tweens = { startTime: 900, prevTime: 990, pauseAll: vi.fn(), resumeAll: vi.fn() };
  const suspension = vi.fn();
  const layout = vi.fn();
  const scene = { events, scale, input: { enabled: true }, time, tweens };
  try {
    watchScene(scene as unknown as Phaser.Scene, suspension, layout);
    win.dispatchEvent(new Event("blur"));
    expect(scene.input.enabled).toBe(false);
    expect(time.paused).toBe(true);
    expect(tweens.pauseAll).toHaveBeenCalledTimes(1);
    doc.hidden = true;
    doc.dispatchEvent(new Event("visibilitychange"));
    win.dispatchEvent(new Event("focus"));
    expect(time.paused).toBe(true);
    now.mockReturnValue(2500);
    doc.hidden = false;
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(time.paused).toBe(false);
    expect(suspension.mock.calls).toEqual([[false], [true], [false]]);
    expect(tweens).toMatchObject({ startTime: 2400, prevTime: 2490 });

    orientation.dispatchEvent(new Event("change"));
    expect(scale.refresh).toHaveBeenCalledTimes(1);
    expect(layout).toHaveBeenCalledTimes(1);
    events.emit(endEvent);
    orientation.dispatchEvent(new Event("change"));
    scale.emit("resize");
    win.dispatchEvent(new Event("blur"));
    expect(layout).toHaveBeenCalledTimes(1);
    expect(tweens.pauseAll).toHaveBeenCalledTimes(1);
  } finally {
    now.mockRestore();
    vi.unstubAllGlobals();
  }
});
