import { Board } from "./board";
import type { PuzzleState } from "./board";
import { GameStatus } from "../shared/types";
import type { LevelData, Move } from "../shared/types";

interface SearchNode {
  state: PuzzleState;
  parent: number;
  move: Move | null;
}

const directions = [
  { dx: -1, dy: 0 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: -1 },
  { dx: 0, dy: 1 },
];

function stateKey(state: PuzzleState): string {
  let key = `${state.queueCursor}|${state.remaining.join(",")}`;
  // Initial gift order and queue order are fixed for the lifetime of a search.
  for (const gift of state.gifts) {
    if (!gift.delivered) key += `|${gift.id},${gift.x},${gift.y}`;
  }
  return key;
}

export function solve(level: LevelData, maxNodes: number): Move[] | null {
  const board = new Board(level);
  if (board.initial.status === GameStatus.Won) return [];
  if (!Number.isFinite(maxNodes) || maxNodes < 1) return null;

  const nodes: SearchNode[] = [{ state: board.initial, parent: -1, move: null }];
  const visited: Record<string, boolean> = { [stateKey(board.initial)]: true };
  const limit = Math.floor(maxNodes);
  for (let index = 0; index < nodes.length && index < limit; index++) {
    const { state } = nodes[index];
    const gifts = state.gifts.filter(gift => !gift.delivered).sort((a, b) => a.id - b.id);
    for (const gift of gifts) {
      for (const direction of directions) {
        const move = { giftId: gift.id, ...direction };
        const next = board.apply(state, move);
        if (next.result.blocked) continue;
        if (next.state.status === GameStatus.Won) {
          const path = [move];
          for (let parent = index; parent !== -1; parent = nodes[parent].parent) {
            const prior = nodes[parent].move;
            if (prior) path.push(prior);
          }
          return path.reverse();
        }

        const key = stateKey(next.state);
        if (visited[key]) continue;
        visited[key] = true;
        nodes.push({ state: next.state, parent: index, move });
      }
    }
  }
  return null;
}
