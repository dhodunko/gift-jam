// Shared contracts. Lead-only. Plain types that map 1:1 to C# for a future Unity port.

export enum GiftColor { Red = 0, Blue = 1, Green = 2, Gold = 3, Purple = 4 }

/** Symbol shown on a gift and its conveyor; index matches GiftColor (colour-blind support). */
export const COLOR_SYMBOL: readonly string[] = ["star", "snowflake", "bell", "tree", "heart"];

export enum Axis { Any = 0, Horizontal = 1, Vertical = 2 }

export enum Side { Top = 0, Right = 1, Bottom = 2, Left = 3 }

export interface Cell { x: number; y: number; }

/** A rectangular gift. (x, y) is its top-left cell. */
export interface GiftDef {
  id: number;
  color: GiftColor;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Optional: gift may move only along one axis. */
  axis?: Axis;
}

/** A conveyor on the board edge. Covers `width` cells starting at `offset` along `side`. */
export interface ExitDef {
  id: number;
  color: GiftColor;
  side: Side;
  offset: number;
  width: number;
}

/** Gifts that appear in freed cells, in order, until the level goal is met (optional twist). */
export interface SpawnDef { gift: GiftDef; }

export interface LevelData {
  id: number;
  name: string;
  /** Rows of the board: '.' playable cell, '#' hole/wall, ' ' outside (lets boards be any shape or split). */
  grid: string[];
  gifts: GiftDef[];
  exits: ExitDef[];
  /** Seconds; 0 = no timer (tutorial). */
  timeLimit: number;
  /** Optional goal per colour; when absent the goal is "deliver every gift on the board". */
  goals?: { color: GiftColor; count: number }[];
  spawns?: SpawnDef[];
  /** Solver-verified solution as a list of moves (filled by the Levels area). */
  solution?: Move[];
}

/** One player command: drag a gift in a direction; it slides until it hits something or exits. */
/**
 * dx, dy are -1, 0 or 1; exactly one of them is non-zero.
 * steps: how many cells the player dragged (Decision #12, free movement). The gift moves up to
 * `steps` cells and stops earlier at an obstacle. If it reaches the outer edge at a matching exit
 * with steps left, it is delivered. Omitted = legacy slide until the first obstacle.
 */
export interface Move { giftId: number; dx: number; dy: number; steps?: number; }

export enum GameStatus { Playing = 0, Won = 1, Lost = 2, Paused = 3 }

export interface GiftState extends GiftDef { delivered: boolean; }

/** Read-only snapshot for Scenes/UI. */
export interface GameState {
  levelId: number;
  status: GameStatus;
  gifts: GiftState[];
  timeLeft: number;
  /** Remaining count per colour (goal progress). */
  remaining: number[];
  moves: number;
}

/** Result of applying a move, so Scenes can animate it. */
export interface MoveResult {
  giftId: number;
  from: Cell;
  to: Cell;
  /** Exit id if the gift left the board, otherwise -1. */
  exitId: number;
  /** True when the gift could not move at all (play a "bump"). */
  blocked: boolean;
  spawned: GiftDef[];
}

export enum GameEvent {
  MoveApplied = 0,  // payload: MoveResult
  Delivered = 1,    // payload: MoveResult
  StateChanged = 2, // payload: GameState
  LevelWon = 3,     // payload: GameState
  LevelLost = 4,    // payload: GameState
}

/** What Core exposes. Created by `createGame(level)`; Core never imports Phaser or the DOM. */
export interface Game {
  apply(move: Move): MoveResult;
  tick(dtSeconds: number): void;
  addTime(seconds: number): void;
  state(): GameState;
  on(event: GameEvent, cb: (payload: unknown) => void): void;
}

/** Saved in localStorage under "gift-jam/save/v1". */
export interface SaveData {
  version: 1;
  unlockedLevel: number;
  stars: number[];          // per level id: 0 or 1
  coins: number;
  noAds: boolean;
  starterPackBought: boolean;
  settings: { music: boolean; sfx: boolean };
  firstClearRewarded: number[];
}
