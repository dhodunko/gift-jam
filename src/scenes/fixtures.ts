import { t } from "../i18n";
import { createMeta } from "../meta";
import { GameEvent, GameStatus, GiftColor, Side } from "../shared/types";
import type { Game, GameState, LevelData, MoveResult } from "../shared/types";
import { fixturePopups } from "./fixturePopups";
import type { ScenePorts } from "./ports";

function getLevel(id: number): LevelData {
  return {
    id, name: id === 1 ? t("fixture.firstGifts") : t("fixture.workshop"),
    grid: [" .... ", "......", "..#...", "......", " .... "],
    gifts: [
      { id: 1, color: GiftColor.Red, x: 2, y: 1, w: 1, h: 1 },
      { id: 2, color: GiftColor.Blue, x: id === 1 ? 2 : 1, y: 3, w: 2, h: 1 },
    ],
    exits: [
      { id: 1, color: GiftColor.Red, side: Side.Right, offset: 1, width: 1 },
      { id: 2, color: GiftColor.Blue, side: Side.Bottom, offset: 2, width: 2 },
    ],
    timeLimit: id === 1 ? 0 : 15,
  };
}

// Scripted demonstration of the event contract on the fixture board.
function createGame(level: LevelData): Game {
  const state: GameState = {
    levelId: level.id, status: GameStatus.Playing,
    gifts: level.gifts.map(gift => ({ ...gift, delivered: false })),
    timeLeft: level.timeLimit, remaining: [1, 1, 0, 0, 0], moves: 0,
  };
  const listeners = new Map<GameEvent, Array<(payload: unknown) => void>>();
  const snapshot = (): GameState => ({
    ...state, gifts: state.gifts.map(gift => ({ ...gift })), remaining: state.remaining.slice(),
  });
  const emit = (event: GameEvent, payload: unknown) => {
    for (const listener of listeners.get(event) ?? []) listener(payload);
  };

  return {
    state: snapshot,
    on(event, cb) {
      const registered = listeners.get(event);
      if (registered) registered.push(cb);
      else listeners.set(event, [cb]);
    },
    apply(move) {
      const gift = state.gifts.find(candidate => candidate.id === move.giftId && !candidate.delivered);
      const from = { x: gift?.x ?? -1, y: gift?.y ?? -1 };
      const result: MoveResult = { giftId: move.giftId, from, to: { ...from }, exitId: -1, blocked: true, spawned: [] };
      if (state.status !== GameStatus.Playing) return result;
      if (gift && ((gift.id === 1 && move.dx === 1 && move.dy === 0)
                || (gift.id === 2 && gift.x === 2 && move.dy === 1 && move.dx === 0))) {
        result.to = gift.id === 1 ? { x: 5, y: 1 } : { x: 2, y: 4 };
        result.blocked = false;
        result.exitId = gift.id;
        gift.x = result.to.x;
        gift.y = result.to.y;
        gift.delivered = true;
        state.remaining[gift.color] = 0;
        if (!state.remaining.some(Boolean)) state.status = GameStatus.Won;
      } else if (gift?.id === 2 && gift.x === 1 && move.dx === 1 && move.dy === 0) {
        gift.x = 2;
        result.to.x = 2;
        result.blocked = false;
      }
      if (!result.blocked) state.moves++;
      emit(GameEvent.MoveApplied, result);
      if (!result.blocked) {
        if (result.exitId !== -1) emit(GameEvent.Delivered, result);
        emit(GameEvent.StateChanged, snapshot());
        if (state.status === GameStatus.Won) emit(GameEvent.LevelWon, snapshot());
      }
      return result;
    },
    tick(seconds) {
      if (!level.timeLimit || state.status !== GameStatus.Playing || seconds <= 0) return;
      state.timeLeft = Math.max(0, state.timeLeft - seconds);
      if (state.timeLeft === 0) state.status = GameStatus.Lost;
      emit(GameEvent.StateChanged, snapshot());
      if (state.status === GameStatus.Lost) emit(GameEvent.LevelLost, snapshot());
    },
    addTime(seconds) {
      if (!level.timeLimit || state.status === GameStatus.Won || seconds <= 0) return;
      state.status = GameStatus.Playing;
      state.timeLeft += seconds;
      emit(GameEvent.StateChanged, snapshot());
    },
  };
}

const records = new Map<string, string>();

export const fixturePorts: ScenePorts = {
  createGame, getLevel, ui: fixturePopups, atlasAvailable: false,
  meta: createMeta({
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => { records.set(key, value); },
  }),
};
