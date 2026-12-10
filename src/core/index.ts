import { Board, copyGift } from "./board";
import { GameEvent, GameStatus } from "../shared/types";
import type { Game, GameState, GiftRemoval, LevelData, Move, MoveResult } from "../shared/types";

export { Board, giftsOfColor } from "./board";
export { solve, solveFrom } from "./solver";

function snapshot(state: GameState): GameState {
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
  private current: GameState;
  private usedRemoval = false;
  private deadlocked = false;

  constructor(level: LevelData) {
    this.board = new Board(level);
    this.current = this.board.initial;
    this.timed = level.timeLimit > 0;
  }

  apply(move: Move): MoveResult {
    const before = this.current;
    const transition = this.board.apply(before, move);
    const { result } = transition;
    const state = result.blocked ? before : this.checkDeadlock(transition.state);
    this.current = state;
    if (before.status !== GameStatus.Playing) return result;

    this.emitMove(GameEvent.MoveApplied, result);
    if (result.blocked) return result;
    if (result.exitId !== -1) this.emitMove(GameEvent.Delivered, result);
    this.publishBoard(state);
    return result;
  }

  removeGifts(giftIds: number[]): GiftRemoval {
    const { state, result } = this.board.removeGifts(this.current, giftIds);
    if (result.giftIds.length) {
      this.usedRemoval = true;
      this.current = this.checkDeadlock(state);
      this.publishBoard(this.current);
    }
    return result;
  }

  isDeadlocked(): boolean { return this.deadlocked; }

  private checkDeadlock(state: GameState): GameState {
    if (!this.usedRemoval || state.status !== GameStatus.Playing || this.board.hasLegalMove(state)) return state;
    this.deadlocked = true;
    return { ...state, status: GameStatus.Lost };
  }

  private publishBoard(state: GameState): void {
    this.emitState(GameEvent.StateChanged, state);
    if (state.status === GameStatus.Won) this.emitState(GameEvent.LevelWon, state);
    if (state.status === GameStatus.Lost) this.emitState(GameEvent.LevelLost, state);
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
    if (this.deadlocked || !this.timed || (state.status !== GameStatus.Playing && state.status !== GameStatus.Lost) ||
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
        spawned: [],
      });
    }
  }

  private emitState(event: GameEvent, state: GameState): void {
    for (const listener of this.listeners[event].slice()) listener(snapshot(state));
  }
}

export function createGame(level: LevelData): Game {
  return new CoreGame(level);
}
