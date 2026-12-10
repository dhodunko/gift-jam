// Shared contracts. Lead-only. Plain types that map 1:1 to C# for a future Unity port.

export enum GiftColor { Red = 0, Blue = 1, Green = 2, Gold = 3, Purple = 4 }

/** Symbol shown on a gift and its conveyor; index matches GiftColor (colour-blind support). */
export const COLOR_SYMBOL: readonly string[] = ["star", "snowflake", "bell", "tree", "heart"];

export enum Axis { Any = 0, Horizontal = 1, Vertical = 2 }

export enum Side { Top = 0, Right = 1, Bottom = 2, Left = 3 }

export interface Cell { x: number; y: number; }

/** A gift anchored at the top-left of its bounding box. */
export interface GiftDef {
  id: number;
  color: GiftColor;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Occupied cell offsets within w × h. Omit for a solid rectangle. */
  cells?: Cell[];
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

/** Legacy queued gift data. */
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
  /** Legacy colour goals and queued gifts are accepted and ignored. */
  goals?: { color: GiftColor; count: number }[];
  spawns?: SpawnDef[];
  twist?: Pick<LevelData, "goals" | "spawns" | "solution"> & { timeLimit: number };
  /** Solver-verified solution as a list of moves (filled by the Levels area). */
  solution?: Move[];
}

/**
 * One drag. `to` is a reachable whole-cell anchor on the board.
 * With `deliver`, use a matching exit at `to` or any reachable anchor if `to` is omitted.
 * On delivery, a signed unit dx/dy can select an exit side.
 * Legacy commands use a signed unit dx/dy and optional positive whole-cell steps.
 * They stop early at obstacles and require a step past a matching exit to deliver.
 * Omit steps for the legacy slide until blocked or delivered.
 */
export interface Move {
  giftId: number;
  dx?: number;
  dy?: number;
  steps?: number;
  to?: Cell;
  deliver?: boolean;
}

export enum GameStatus { Playing = 0, Won = 1, Lost = 2, Paused = 3 }

export interface GiftState extends GiftDef { delivered: boolean; }

/** Read-only snapshot for Scenes/UI. */
export interface GameState {
  levelId: number;
  status: GameStatus;
  gifts: GiftState[];
  timeLeft: number;
  /** Undelivered gifts per colour. */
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
  /** Legacy field, always empty. */
  spawned: GiftDef[];
}

export interface GiftRemoval {
  giftIds: number[];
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
  removeGifts(giftIds: number[]): GiftRemoval;
  isDeadlocked(): boolean;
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
