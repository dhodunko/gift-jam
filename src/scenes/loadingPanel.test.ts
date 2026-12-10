import { EventEmitter } from "eventemitter3";
import type Phaser from "phaser";
import { describe, expect, it, vi } from "vitest";
import { showLoadingPanel } from "./loadingPanel";

vi.mock("phaser", () => ({
  default: {
    Loader: { Events: { PROGRESS: "progress", COMPLETE: "complete" } },
    Scenes: { Events: { SHUTDOWN: "shutdown" } },
  },
}));
vi.mock("./presentation", () => ({ label: vi.fn() }));
vi.mock("./workshopControls", () => ({ paintPill: vi.fn(), WORKSHOP_INK: "#48292c" }));

function sceneWithQueue(size: number) {
  const load = Object.assign(new EventEmitter(), { list: { size } });
  const events = new EventEmitter();
  const rect = { setOrigin: vi.fn().mockReturnThis(), setScale: vi.fn().mockReturnThis() };
  const destroy = vi.fn();
  const container = vi.fn(() => ({ destroy }));
  const scene = {
    load, events, textures: { exists: () => false },
    add: { rectangle: () => rect, graphics: vi.fn(), container },
  } as unknown as Phaser.Scene;
  return { scene, load, events, rect, container, destroy };
}

describe("scene loading panel", () => {
  it("skips the panel when the destination has nothing to load", () => {
    const { scene, load, container } = sceneWithQueue(0);
    showLoadingPanel(scene);

    expect(container).not.toHaveBeenCalled();
    expect(load.eventNames()).toEqual([]);
  });

  it("stays on screen until asset processing completes", () => {
    const { scene, load, events, rect, destroy } = sceneWithQueue(2);
    showLoadingPanel(scene);
    load.emit("progress", 1);

    expect(rect.setScale).toHaveBeenLastCalledWith(1, 1);
    expect(destroy).not.toHaveBeenCalled();
    load.emit("complete");

    expect(destroy).toHaveBeenCalledOnce();
    expect(load.eventNames()).toEqual([]);
    expect(events.eventNames()).toEqual([]);
  });

  it("detaches loader handlers if the scene shuts down during loading", () => {
    const { scene, load, events } = sceneWithQueue(1);
    showLoadingPanel(scene);
    events.emit("shutdown");

    expect(load.eventNames()).toEqual([]);
  });
});
