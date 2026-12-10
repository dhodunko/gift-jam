import { describe, expect, it } from "vitest";
import { receiverParcelLayout } from "./receiverParcels";

describe("receiver parcel layout", () => {
  it.each([
    { sleigh: true, slots: [{ x: -5, y: -7 }, { x: -22, y: -9 }, { x: 12, y: -9 }, { x: -4, y: -22 }] },
    { sleigh: false, slots: [{ x: 0, y: -14 }, { x: -13, y: -18 }, { x: 13, y: -18 }, { x: 0, y: -29 }] },
  ])("fills four successive slots and caps the visible pile (sleigh: $sleigh)", ({ sleigh, slots }) => {
    for (const delivered of [0, 1, 2, 3, 4, 5, 10]) {
      expect(receiverParcelLayout(delivered, sleigh, false)).toEqual(slots.slice(0, delivered));
    }
  });

  it("mirrors the offsets of a flipped sleigh", () => {
    const slots = receiverParcelLayout(4, true, false);
    expect(receiverParcelLayout(4, true, true)).toEqual(slots.map(({ x, y }) => ({ x: -x, y })));
  });
});
