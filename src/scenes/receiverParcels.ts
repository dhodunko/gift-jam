// Pixel offsets from the center of the receiver art at its board display size.
const SLEIGH_PARCELS = [
  { x: -5, y: -7 },
  { x: -22, y: -9 },
  { x: 12, y: -9 },
  { x: -4, y: -22 },
] as const;

const SACK_PARCELS = [
  { x: 0, y: -14 },
  { x: -13, y: -18 },
  { x: 13, y: -18 },
  { x: 0, y: -29 },
] as const;

export const MAX_RECEIVER_PARCELS = SLEIGH_PARCELS.length;

export function receiverParcelLayout(delivered: number, sleigh: boolean, flipped: boolean) {
  const slots = sleigh ? SLEIGH_PARCELS : SACK_PARCELS;
  return slots.slice(0, Math.min(delivered, MAX_RECEIVER_PARCELS))
    .map(({ x, y }) => ({ x: flipped ? -x : x, y }));
}
