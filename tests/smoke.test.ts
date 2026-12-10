import { describe, expect, it } from "vitest";
import pkg from "../package.json";

describe("repo", () => {
  it("has the game name", () => {
    expect(pkg.name).toBe("gift-jam");
  });
});
