import type { GameState, GiftColor } from "../shared/types";

export function isColorDone(state: GameState, color: GiftColor): boolean {
  return state.remaining[color] === 0;
}
