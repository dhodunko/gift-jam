import { Board, copyGift } from "./board";
import type { PuzzleState } from "./board";
import { GameEvent, GameStatus } from "../shared/types";
import type { Game, GameState, LevelData, Move, MoveResult } from "../shared/types";

export { Board } from "./board";
export { solve } from "./solver";

function snapshot(state: PuzzleState): GameState {
  return {
    levelId: state.levelId,
    status: state.status,
    gifts: state.gifts.map(gift => ({ ...copyGift(gift), delivered: gift.delivered })),
    timeLeft: state.timeLeft,
    remaining: state.remaining.slice(),
    moves: state.moves,
  };
}

class CoreGame implements Game {
  private readonly board: Board;
  private readonly timed: boolean;
  private readonly listeners: ((payload: unknown) => void)[][] = [[], [], [], [], []];
  private current: PuzzleState;

  constructor(level: LevelData) {
    this.board = new Board(level);
    this.current = this.board.initial;
    this.timed = level.timeLimit > 0;
  }

  apply(move: Move): MoveResult {
    const before = this.current;
    const { state, result } = this.board.apply(before, move);
    this.current = state;
    if (before.status !== GameStatus.Playing) return result;

    this.emitMove(GameEvent.MoveApplied, result);
    if (result.blocked) return result;
    if (result.exitId !== -1) this.emitMove(GameEvent.Delivered, result);
    this.emitState(GameEvent.StateChanged, state);
    if (state.status === GameStatus.Won) this.emitState(GameEvent.LevelWon, state);
    return result;
  }

  tick(dtSeconds: number): void {
    const state = this.current;
    if (!this.timed || state.status !== GameStatus.Playing ||
        !Number.isFinite(dtSeconds) || dtSeconds <= 0) return;

    const timeLeft = Math.max(0, state.timeLeft - dtSeconds);
    if (timeLeft === state.timeLeft) return;
    const status = timeLeft === 0 ? GameStatus.Lost : GameStatus.Playing;
    const next = { ...state, timeLeft, status };
    this.current = next;
    this.emitState(GameEvent.StateChanged, next);
    if (status === GameStatus.Lost) this.emitState(GameEvent.LevelLost, next);
  }

  addTime(seconds: number): void {
    const state = this.current;
    if (!this.timed || (state.status !== GameStatus.Playing && state.status !== GameStatus.Lost) ||
        !Number.isFinite(seconds) || seconds <= 0) return;

    const timeLeft = state.timeLeft + seconds;
    this.current = { ...state, timeLeft, status: GameStatus.Playing };
    this.emitState(GameEvent.StateChanged, this.current);
  }

  state(): GameState {
    return snapshot(this.current);
  }

  on(event: GameEvent, cb: (payload: unknown) => void): void {
    this.listeners[event].push(cb);
  }

  private emitMove(event: GameEvent, result: MoveResult): void {
    for (const listener of this.listeners[event].slice()) {
      listener({
        ...result,
        from: { ...result.from },
        to: { ...result.to },
        spawned: result.spawned.map(copyGift),
      });
    }
  }

  private emitState(event: GameEvent, state: PuzzleState): void {
    for (const listener of this.listeners[event].slice()) listener(snapshot(state));
  }
}

export function createGame(level: LevelData): Game {
  return new CoreGame(level);
}
