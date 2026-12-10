import type { ReachablePlacement } from "../core/board";

export function reachableExitIds(placements: readonly ReachablePlacement[]): ReadonlySet<number> {
  const ids = new Set<number>();
  for (const { exits } of placements) {
    for (const { id } of exits) ids.add(id);
  }
  return ids;
}

export function updateEntranceHighlights(
  belts: ReadonlyMap<number, { mouthGlow: { setVisible(visible: boolean): unknown } }>,
  exitIds?: ReadonlySet<number>,
): void {
  for (const [id, { mouthGlow }] of belts) mouthGlow.setVisible(exitIds?.has(id) ?? false);
}
