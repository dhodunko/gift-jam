import { describe, expect, it, vi } from "vitest";
import { Axis, GiftColor, type GiftDef } from "../shared/types";
import { GIFT_PATTERNS, patternInk, patternRepeat, patternTextureKey } from "./giftPatterns";
import { giftOutline, giftTextureKey, hasJoinedWrap } from "./giftTexture";

vi.mock("./presentation", () => ({ palette: vi.fn() }));

const paper = "#D74D59";
const gift: GiftDef = { id: 1, x: 0, y: 0, w: 3, h: 2, color: GiftColor.Red,
  cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }] };

describe("tone-on-tone patterns", () => {
  it("keeps the approved colour order, stroke weight and repeat coverage", () => {
    const { 0: stripes, 1: dots, 2: diamonds, 3: waves, 4: zigzags } = GIFT_PATTERNS;
    expect(Object.values(GIFT_PATTERNS).map(motif => motif.kind))
      .toEqual(["stripes", "dots", "diamonds", "waves", "zigzags"]);
    for (const motif of [stripes, waves, zigzags]) expect(motif.stroke).toBeGreaterThanOrEqual(2.5);
    // The steepest wave tangent bounds the length of its entire curved stroke.
    const coverage = [
      stripes.stroke * Math.SQRT2 / stripes.xPeriod,
      Math.PI * dots.radius ** 2 / (dots.xPeriod * dots.yPeriod),
      2 * diamonds.halfWidth * diamonds.halfHeight / (diamonds.xPeriod * diamonds.yPeriod),
      waves.stroke * Math.hypot(1, 4 * waves.rise / waves.xPeriod) / waves.yPeriod,
      zigzags.stroke * Math.hypot(1, 2 * zigzags.rise / zigzags.xPeriod) / zigzags.yPeriod,
    ];
    for (const fraction of coverage) expect(fraction).toBeLessThanOrEqual(0.2);
  });

  it("uses the sketch's opaque, same-hue ink at 15 lightness points below the paper", () => {
    const expected = [
      ["#D74D59", [355, 63, 42]], ["#3188BB", [202, 58, 31]], ["#459760", [140, 37, 28]],
      ["#E8AA44", [37, 78, 44]], ["#9A63B5", [280, 36, 40]],
    ] as const;
    for (const [base, hsl] of expected) {
      expect(patternInk(base).match(/[\d.]+/g)?.map(value => Math.round(Number(value)))).toEqual(hsl);
    }
  });

  it("retains the parcel-wide repeat phase on successive cells and joins T footprints", () => {
    const first = patternRepeat(0, 64, 20);
    const next = patternRepeat(64, 64, 20);
    expect(first.start).toBe(-20);
    expect(next.start).toBe(40);
    expect(next.start).toBeLessThan(first.end);
    expect(hasJoinedWrap(gift)).toBe(true);
    const outline = giftOutline(gift.cells!, 64);
    expect(outline).toHaveLength(16);
    expect(outline).toContainEqual({ x: 64, y: 63 });
  });

  it("versions gift and mouth caches and separates distinct parcel art", () => {
    const key = giftTextureKey(gift, 64, paper);
    expect(key).toMatch(/-tone-on-tone-v1$/);
    expect(patternTextureKey("board-mouth")).toBe("board-mouth-tone-on-tone-v1");
    expect(giftTextureKey({ ...gift, id: 9, x: 1, cells: gift.cells!.slice().reverse() }, 64, paper)).toBe(key);
    expect(new Set([
      key,
      giftTextureKey(gift, 56, paper),
      giftTextureKey(gift, 64, "#ca4949"),
      giftTextureKey({ ...gift, axis: Axis.Vertical }, 64, paper),
      giftTextureKey({ ...gift, cells: undefined }, 64, paper),
      giftTextureKey({ ...gift, color: GiftColor.Blue }, 64, paper),
    ]).size).toBe(6);
  });
});
