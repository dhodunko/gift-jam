import { Board } from "./board";
import type { ReachablePlacement } from "./board";
import { GameStatus } from "../shared/types";
import type { GameState, LevelData, Move } from "../shared/types";

interface SearchNode {
  state: GameState;
  parent: number;
  move: Move | null;
}

interface Action {
  giftIndex: number;
  anchor: ReachablePlacement;
  exitId: number;
  move: Move;
}

function stateKey(state: GameState): string {
  let key = "";
  for (const gift of state.gifts) {
    if (!gift.delivered) key += `|${gift.id},${gift.x},${gift.y}`;
  }
  return key;
}

function actions(board: Board, state: GameState): Action[] {
  const parking: Action[] = [];
  const indices = state.gifts.map((_, index) => index).sort((a, b) => state.gifts[a].id - state.gifts[b].id);
  for (const giftIndex of indices) {
    const gift = state.gifts[giftIndex];
    if (gift.delivered) continue;
    const placements = board.reachable(state, gift.id);
    const exitAnchor = placements.find(anchor => anchor.exits.length > 0);
    if (exitAnchor) {
      const exitId = exitAnchor.exits[0].id;
      // Delivering a gift opens space and removes any need to move it later.
      return [{ giftIndex, anchor: exitAnchor, exitId, move: { giftId: gift.id, deliver: true } }];
    }
    for (let i = 1; i < placements.length; i++) {
      const anchor = placements[i];
      parking.push({ giftIndex, anchor, exitId: -1, move: { giftId: gift.id, to: { x: anchor.x, y: anchor.y } } });
    }
  }
  return parking;
}

export function solve(level: LevelData, maxNodes: number): Move[] | null {
  const board = new Board(level);
  return solveFrom(board, board.initial, maxNodes);
}

export function solveFrom(board: Board, start: GameState, maxNodes: number): Move[] | null {
  if (start.status === GameStatus.Won) return [];
  if (start.status !== GameStatus.Playing) return null;
  if (!Number.isFinite(maxNodes) || maxNodes < 1) return null;

  const nodes: SearchNode[] = [{ state: start, parent: -1, move: null }];
  const visited: Record<string, boolean> = { [stateKey(start)]: true };
  const limit = Math.floor(maxNodes);
  for (let index = 0; index < nodes.length && index < limit; index++) {
    const { state } = nodes[index];
    for (const { giftIndex, anchor, exitId, move } of actions(board, state)) {
      const { state: next } = board.applyPlacement(state, giftIndex, anchor, exitId);
      if (next.status === GameStatus.Won) {
        const path: Move[] = [move];
        for (let parent = index; parent !== -1; parent = nodes[parent].parent) {
          const prior = nodes[parent].move;
          if (prior) path.push(prior);
        }
        return path.reverse();
      }

      const key = stateKey(next);
      if (!visited[key]) {
        visited[key] = true;
        nodes.push({ state: next, parent: index, move });
      }
    }
  }
  return null;
}
