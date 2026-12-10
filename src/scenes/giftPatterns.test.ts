import { describe, expect, it, vi } from "vitest";
import { createGame } from "../core";
import { getLevel } from "../levels";
import { Axis, GiftColor, Side, type GiftDef, type LevelData } from "../shared/types";
import { GIFT_PATTERNS, giftPatternIndices, patternInk, patternRepeat } from "./giftPatterns";
import { giftOutline, giftTextureKey, hasJoinedWrap } from "./giftTexture";

vi.mock("./presentation", () => ({ palette: vi.fn() }));

const paper = "#D74D59";
const gift: GiftDef = { id: 1, x: 0, y: 0, w: 3, h: 2, color: GiftColor.Red,
  cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 1, y: 1 }] };

describe("tone-on-tone patterns", () => {
  it("keeps the five motifs, stroke weight and repeat coverage", () => {
    const [stripes, dots, diamonds, waves, zigzags] = GIFT_PATTERNS;
    expect(GIFT_PATTERNS.map(motif => motif.kind))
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

  it("gives every repeated campaign colour a stable mix of patterns", () => {
    for (let id = 1; id <= 30; id++) {
      const level = getLevel(id);
      const patterns = giftPatternIndices(level);
      expect(giftPatternIndices(getLevel(id))).toEqual(patterns);
      const relocated = level.gifts.map(gift => ({ ...gift, x: gift.x + 2, y: gift.y + 1 })).reverse();
      expect(giftPatternIndices({ id, gifts: relocated })).toEqual(patterns);
      for (const color of new Set(level.gifts.map(gift => gift.color))) {
        const group = level.gifts.filter(gift => gift.color === color);
        expect(new Set(group.map(gift => patterns.get(gift.id))).size)
          .toBe(Math.min(group.length, GIFT_PATTERNS.length));
      }
    }
  });

  it("delivers two same-colour gifts with different patterns through the same exit", () => {
    const first = { ...gift, cells: undefined, w: 1, h: 1 };
    const second = { ...first, id: 6, x: 1 };
    const level: LevelData = {
      id: 1, name: "Pattern fixture", grid: [".."], gifts: [first, second], timeLimit: 0,
      exits: [{ id: 7, color: GiftColor.Red, side: Side.Right, offset: 0, width: 1 }],
    };
    const patterns = giftPatternIndices(level);
    expect(patterns.get(first.id)).not.toBe(patterns.get(second.id));
    const game = createGame(level);
    expect(game.apply({ giftId: second.id, deliver: true }).exitId).toBe(7);
    expect(game.apply({ giftId: first.id, deliver: true }).exitId).toBe(7);
  });

  it("shares parcel textures by colour, pattern and shape across gift IDs and axis locks", () => {
    const key = giftTextureKey(gift, 64, paper, 0);
    const moved = { ...gift, id: 9, x: 1, axis: Axis.Vertical, cells: gift.cells!.slice().reverse() };
    expect(giftTextureKey(moved, 64, paper, 0)).toBe(key);
    expect(new Set([
      key,
      giftTextureKey(gift, 56, paper, 0),
      giftTextureKey(gift, 64, "#ca4949", 0),
      giftTextureKey({ ...gift, cells: undefined }, 64, paper, 0),
      giftTextureKey({ ...gift, color: GiftColor.Blue }, 64, paper, 0),
      giftTextureKey(gift, 64, paper, 1),
    ]).size).toBe(6);
    const colors = [GiftColor.Red, GiftColor.Blue, GiftColor.Green, GiftColor.Gold, GiftColor.Purple];
    const keys = colors.flatMap(color =>
      GIFT_PATTERNS.map((_, index) => giftTextureKey({ ...gift, color }, 64, paper, index)));
    expect(new Set(keys).size).toBe(25);
  });
});
