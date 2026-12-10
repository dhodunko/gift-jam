import type Phaser from "phaser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forcedLevelBackground, installCheats, startLevelTiming } from "../src/cheats";

const flagKey = "gift-jam/cheats";
const backgroundKey = "gift-jam/level-background";

class ElementStub extends EventTarget {
  children: ElementStub[] = [];
  style: Record<string, string> = {};
  textContent = "";
  value = "";

  constructor(readonly tag: string) { super(); }

  append(...children: ElementStub[]): void { this.children.push(...children); }
  add(child: ElementStub): void { this.append(child); }
  setAttribute = vi.fn();
}

const events = { on: vi.fn() };
const game = { events } as unknown as Phaser.Game;
const storage = new Map<string, string>();
const address = { search: "" };
let page: EventTarget;
let body: ElementStub;

describe("production cheat opt-in", () => {
  beforeEach(() => {
    page = Object.assign(new EventTarget(), {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
    });
    storage.clear();
    address.search = "";
    body = new ElementStub("body");
    vi.stubGlobal("window", page);
    vi.stubGlobal("location", address);
    vi.stubGlobal("document", { body, createElement: (tag: string) => new ElementStub(tag) });
    vi.stubGlobal("Option", ElementStub);
    events.on.mockClear();
  });

  afterEach(() => vi.unstubAllGlobals());

  function tapCorner(times: number): void {
    for (let count = 0; count < times; count++) {
      const tap = new Event("pointerdown", { cancelable: true });
      Object.assign(tap, { clientX: 10, clientY: 10 });
      expect(page.dispatchEvent(tap)).toBe(true);
    }
  }

  it("creates no cheat UI and leaves repeated corner taps alone", () => {
    installCheats(game);
    expect(body.children).toHaveLength(0);
    tapCorner(5);
    expect(body.children).toHaveLength(0);
    tapCorner(25);
    expect(body.children).toHaveLength(0);
    expect(storage.has(flagKey)).toBe(false);
  });

  it("opens the panel via the toggle with the URL flag and remembers the flag", () => {
    address.search = "?cheats=1";
    installCheats(game);
    expect(storage.get(flagKey)).toBe("1");
    const [toggle] = body.children;
    expect(toggle.tag).toBe("button");
    tapCorner(5);
    expect(body.children).toHaveLength(1);
    toggle.dispatchEvent(new Event("click"));
    expect(body.children[1]?.children[0]?.children[1]?.children[0]?.tag).toBe("input");

    address.search = "";
    body.children = [];
    installCheats(game);
    expect(body.children[0]?.tag).toBe("button");
  });

  it("clears stored opt-in and the background override with ?cheats=0", () => {
    storage.set(flagKey, "1");
    storage.set(backgroundKey, "snow");
    installCheats(game);
    expect(forcedLevelBackground()).toBe("snow");
    expect(startLevelTiming(1)).toBeTypeOf("function");

    address.search = "?cheats=0";
    body.children = [];
    installCheats(game);
    expect(storage.has(flagKey)).toBe(false);
    expect(storage.has(backgroundKey)).toBe(false);
    expect(body.children).toHaveLength(0);
    tapCorner(5);
    expect(body.children).toHaveLength(0);
  });

  it("keeps the URL opt-in usable when storage rejects writes", () => {
    vi.spyOn(window.localStorage, "setItem").mockImplementation(() => {
      throw new Error("storage unavailable");
    });
    address.search = "?cheats=1";
    installCheats(game);
    expect(body.children[0]?.tag).toBe("button");
  });

  it("ignores a leftover override and leaves timing and frame sampling off without opt-in", () => {
    storage.set(backgroundKey, "night");
    installCheats(game);
    tapCorner(10);
    expect(forcedLevelBackground()).toBeUndefined();
    expect(startLevelTiming(2)).toBeUndefined();
    expect(events.on).not.toHaveBeenCalled();
    expect(body.children).toHaveLength(0);
  });
});
