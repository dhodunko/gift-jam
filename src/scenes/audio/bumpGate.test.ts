import { describe, expect, it } from "vitest";
import { BumpGate } from "./bumpGate";

describe("BumpGate", () => {
  it("throttles rapid contacts globally and remembers each blocker independently", () => {
    const gate = new BumpGate();
    expect(gate.shouldPlay(0, "gift:2")).toBe(true);
    expect(gate.shouldPlay(10, undefined)).toBe(false);
    expect(gate.shouldPlay(449, "wall")).toBe(false);
    gate.endContact();
    expect(gate.shouldPlay(450, "wall")).toBe(true);
    gate.endContact();
    expect(gate.shouldPlay(450, "gift:2")).toBe(false);
    gate.endContact();
    expect(gate.shouldPlay(900, "gift:2")).toBe(true);
    gate.endContact();
    expect(gate.shouldPlay(1350, "gift:2")).toBe(false);
    gate.endContact();
    expect(gate.shouldPlay(1800, "gift:2")).toBe(true);
  });

  it("stays silent through a long slide, even when the blocker key changes", () => {
    const gate = new BumpGate();
    expect(gate.shouldPlay(0, "wall")).toBe(true);
    expect(gate.shouldPlay(1000, "wall")).toBe(false);
    expect(gate.shouldPlay(2000, "gift:2")).toBe(false);
    gate.endContact();
    expect(gate.shouldPlay(2001, "gift:2")).toBe(true);
  });

  it("keeps cooldowns across pointer-up and starts fresh on the next level", () => {
    const gate = new BumpGate();
    expect(gate.shouldPlay(50, "wall")).toBe(true);
    gate.endContact();
    expect(gate.shouldPlay(500, "wall")).toBe(false);
    expect(gate.shouldPlay(1000, "wall")).toBe(false);
    expect(new BumpGate().shouldPlay(500, "wall")).toBe(true);
  });
});
