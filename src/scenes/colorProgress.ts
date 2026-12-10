import { GameStatus, type GameState, type GiftColor, type LevelData } from "../shared/types";

export function isColorDone(state: GameState, color: GiftColor, level: LevelData): boolean {
  if (state.remaining[color] > 0 || state.gifts.some(gift => gift.color === color && !gift.delivered)) return false;
  // Explicit goals may be smaller than the queue. Core stops spawning once the level is won.
  return state.status === GameStatus.Won || !level.spawns?.some(({ gift }) =>
    gift.color === color && !state.gifts.some(seen => seen.id === gift.id));
}
