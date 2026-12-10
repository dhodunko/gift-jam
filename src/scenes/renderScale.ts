export function selectRenderScale(dpr = 1, hardwareConcurrency?: number, deviceMemory?: number): number {
  const lowEnd = (hardwareConcurrency !== undefined && hardwareConcurrency <= 4)
    || (deviceMemory !== undefined && deviceMemory <= 4);
  return Math.min(dpr > 0 ? dpr : 1, lowEnd ? 2 : 3);
}
