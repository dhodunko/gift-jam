import { expect, it } from "vitest";
import { selectRenderScale } from "./renderScale";

it("uses device pixel density up to the device's render cap", () => {
  expect(selectRenderScale()).toBe(1);
  expect(selectRenderScale(2.75, 8, 8)).toBe(2.75);
  expect(selectRenderScale(4)).toBe(3);
  expect(selectRenderScale(4, 4, 8)).toBe(2);
  expect(selectRenderScale(4, 8, 3)).toBe(2);
  expect(selectRenderScale(3, 8, 4)).toBe(2);
  expect(selectRenderScale(1.5, 4)).toBe(1.5);
});
