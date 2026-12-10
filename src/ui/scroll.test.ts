import type Phaser from "phaser";
import { EventEmitter } from "eventemitter3";
import { ScrollArea } from "./scroll";
import { describe, expect, it, vi } from "vitest";
import { clampScroll, FRAME_MS, inertiaDecay, inertiaStep, isScrollDrag, rubberBand, unbandScroll } from "./scrollMath";

describe("scroll math", () => {
  it("clamps to both edges and handles a list that fits", () => {
    expect(clampScroll(-5, 100)).toBe(0);
    expect(clampScroll(120, 100)).toBe(100);
    expect(clampScroll(42, 100)).toBe(42);
    expect(clampScroll(42, 0)).toBe(0);
  });

  it("resists pulls symmetrically and limits overscroll to the viewport height", () => {
    expect(rubberBand(50, 100, 200)).toBe(50);
    const pull = rubberBand(-40, 100, 200);
    expect(pull).toBeGreaterThan(-40);
    expect(pull).toBeLessThan(0);
    expect(rubberBand(140, 100, 200)).toBeCloseTo(100 - pull);
    expect(rubberBand(-1e6, 100, 200)).toBeGreaterThan(-200);
    expect(unbandScroll(pull, 100, 200)).toBeCloseTo(-40);
  });

  it("starts a drag at six pixels, including diagonal motion in either direction", () => {
    expect(isScrollDrag(0, 0)).toBe(false);
    expect(isScrollDrag(0, 5.99)).toBe(false);
    expect(isScrollDrag(0, -6)).toBe(true);
    expect(isScrollDrag(6, 0)).toBe(true);
    expect(isScrollDrag(4, 4)).toBe(false);
    expect(isScrollDrag(-4, 5)).toBe(true);
  });

  it("integrates inertia consistently across frame sizes", () => {
    const decay = inertiaDecay(FRAME_MS, false);
    const first = inertiaStep(50, -1, decay, false);
    const second = inertiaStep(first, -decay, decay, false);
    expect(decay).toBeCloseTo(0.95);
    expect(first).toBeLessThan(50);
    expect(second).toBeCloseTo(inertiaStep(50, -1, inertiaDecay(2 * FRAME_MS, false), false));
  });

  it("decays faster and travels less with reduced motion", () => {
    const normal = inertiaDecay(100, false);
    const reduced = inertiaDecay(100, true);
    expect(reduced).toBeLessThan(normal);
    expect(inertiaStep(0, 1, reduced, true)).toBeLessThan(inertiaStep(0, 1, normal, false));
  });
});

it("recovers the next row tap after a missed release and cancels a dragged tap", () => {
  const hit = Object.assign(new EventEmitter(), {
    setInteractive() { return this; },
    setScrollFactor() { return this; },
    destroy() {},
  });
  const scene = {
    add: { zone: () => hit }, input: new EventEmitter(), events: new EventEmitter(),
    game: { events: new EventEmitter() }, scale: { displayScale: { x: 1, y: 1 } },
  };
  const content = { y: 0 };
  const host = { y: 0, add() {} };
  const scroll = new ScrollArea(scene as unknown as Phaser.Scene,
    content as Phaser.GameObjects.Container, host as unknown as Phaser.GameObjects.Container,
    { x: 0, y: 0, width: 100, height: 100, contentHeight: 100 });
  const row = new EventEmitter();
  const tap = vi.fn();
  scroll.bind(row as unknown as Phaser.GameObjects.Zone, tap);
  const pointer = { primaryDown: true, button: 0, x: 10, y: 10, event: { timeStamp: 0 } };
  const event = { stopPropagation() {} };
  row.emit("pointerdown", pointer, 0, 0, event);
  pointer.y += 12;
  scene.input.emit("pointermove", pointer);
  pointer.primaryDown = false; // The scene missed pointerup while input was disabled.
  pointer.primaryDown = true;
  row.emit("pointerdown", pointer, 0, 0, event);
  pointer.primaryDown = false;
  row.emit("pointerup", pointer, 0, 0, event);
  expect(tap).toHaveBeenCalledOnce();

  pointer.primaryDown = true;
  row.emit("pointerdown", pointer, 0, 0, event);
  pointer.y += 12;
  pointer.primaryDown = false;
  row.emit("pointerup", pointer, 0, 0, event);
  expect(tap).toHaveBeenCalledOnce();
  scroll.destroy();
  expect(row.listenerCount("pointerdown")).toBe(0);
  expect(scene.input.listenerCount("pointermove")).toBe(0);
});
