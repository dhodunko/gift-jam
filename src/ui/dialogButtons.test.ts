import { describe, expect, it } from "vitest";
import { dialogButtonFrame } from "./dialogButtons";

describe("dialog button frames", () => {
  it("maps explicit tones independently of the initial focus", () => {
    expect(dialogButtonFrame("positive")).toBe("btn_positive");
    expect(dialogButtonFrame("neutral", true)).toBe("btn_neutral");
    expect(dialogButtonFrame("negative", true)).toBe("btn_negative");
  });

  it("defaults to positive for primary actions and neutral for secondary actions", () => {
    expect(dialogButtonFrame(undefined, true)).toBe("btn_positive");
    expect(dialogButtonFrame()).toBe("btn_neutral");
  });
});
