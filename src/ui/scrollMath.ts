export const FRAME_MS = 1000 / 60;
export const DRAG_THRESHOLD = 6;
const BAND_STRENGTH = 0.55;

export function clampScroll(offset: number, max: number): number {
  return Math.max(0, Math.min(max, offset));
}

export function isScrollDrag(dx: number, dy: number): boolean {
  return dx * dx + dy * dy >= DRAG_THRESHOLD * DRAG_THRESHOLD;
}

export function rubberBand(offset: number, max: number, height: number): number {
  const edge = clampScroll(offset, max);
  const distance = offset - edge;
  return edge + distance * BAND_STRENGTH / (1 + Math.abs(distance) * BAND_STRENGTH / height);
}

export function unbandScroll(offset: number, max: number, height: number): number {
  const edge = clampScroll(offset, max);
  const distance = offset - edge;
  return edge + distance / (BAND_STRENGTH * (1 - Math.abs(distance) / height));
}

export function inertiaDecay(dt: number, reduceMotion: boolean): number {
  return (reduceMotion ? 0.8 : 0.95) ** (dt / FRAME_MS);
}

// Integrate the exponentially decaying velocity over the frame.
export function inertiaStep(offset: number, velocity: number, decay: number, reduceMotion: boolean): number {
  const frameDecay = inertiaDecay(FRAME_MS, reduceMotion);
  return offset + velocity * FRAME_MS * (decay - 1) / Math.log(frameDecay);
}
