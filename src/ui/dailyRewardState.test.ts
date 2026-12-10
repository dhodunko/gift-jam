import { describe, expect, it } from "vitest";
import { dailyCountdown, isDailyCardClaimed } from "./dailyRewardState";

describe("daily reward display", () => {
  it("checks past days and checks today only after the claim", () => {
    const available = { day: 3, canClaim: true };
    expect([1, 2, 3, 4, 5, 6, 7].filter(day => isDailyCardClaimed(day, available))).toEqual([1, 2]);
    expect(isDailyCardClaimed(3, { ...available, canClaim: false })).toBe(true);
    expect(isDailyCardClaimed(7, { day: 1, canClaim: true })).toBe(false);
    expect(isDailyCardClaimed(7, { day: 7, canClaim: false })).toBe(true);
  });

  it("rounds up partial minutes and clamps at midnight", () => {
    const midnight = 86_400_000;
    expect(dailyCountdown(midnight, midnight - 3_600_001)).toBe("01:01");
    expect(dailyCountdown(midnight, midnight - 1)).toBe("00:01");
    expect(dailyCountdown(midnight, midnight)).toBe("00:00");
    expect(dailyCountdown(midnight, midnight + 60_000)).toBe("00:00");
  });
});
