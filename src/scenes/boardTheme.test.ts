import { describe, expect, it } from "vitest";
import workshop from "../../public/assets/theme.json";
import { BOARD_THEMES } from "./boardTheme";
import { backgroundForLevel } from "./levelBackground";

function luminance(hex: string): number {
  const channels = [1, 3, 5].map(index => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

describe("board themes", () => {
  it("provides a complete palette for every level background", () => {
    const variants = Array.from({ length: 30 }, (_, index) => backgroundForLevel(index + 1));
    expect(Object.keys(BOARD_THEMES).sort()).toEqual([...new Set(variants)].sort());
    for (const theme of Object.values(BOARD_THEMES)) {
      for (const color of [theme.cell, theme.hole, ...theme.rim.slice(1)]) {
        expect(color).toMatch(/^#[\da-f]{6}$/i);
      }
      expect(theme.rim[0]).toMatch(/^rgba\(/);
      expect(theme.entranceHighlight).toMatch(/^rgba\(/);
      for (const color of [theme.plate, theme.track]) {
        expect(Number.isInteger(color) && color >= 0 && color <= 0xffffff).toBe(true);
      }
    }
  });

  it.each(Object.entries(BOARD_THEMES))("keeps gifts readable on %s cells", (_, theme) => {
    const cell = luminance(theme.cell) + 0.05;
    expect(workshop.giftColors).toHaveLength(5);
    for (const color of workshop.giftColors) {
      const gift = luminance(color) + 0.05;
      expect(Math.max(cell, gift) / Math.min(cell, gift), color).toBeGreaterThanOrEqual(1.3);
    }
  });
});
