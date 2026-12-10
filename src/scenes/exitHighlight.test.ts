import { expect, it, vi } from "vitest";
import level from "../../levels/level-24.json";
import { Board, createGame } from "../core";
import { reachableExitIds, updateEntranceHighlights } from "./exitHighlight";

it("lights only deliverable L24 entrances and clears the glow on release", () => {
  const board = new Board(level);
  const game = createGame(level);
  const belts = new Map(level.exits.map(({ id }) => [id, { mouthGlow: { setVisible: vi.fn() } }]));
  const highlighted = () => [...belts].filter(([, belt]) => belt.mouthGlow.setVisible.mock.lastCall?.[0])
    .map(([id]) => id);
  const pick = (giftId: number) =>
    updateEntranceHighlights(belts, reachableExitIds(board.reachable(game.state(), giftId)));

  pick(6);
  expect(highlighted()).toEqual([6]);
  updateEntranceHighlights(belts);
  expect(highlighted()).toEqual([]);

  pick(1);
  expect(highlighted()).toEqual([]);
  for (const move of level.solution.slice(0, 5)) game.apply(move);
  pick(1);
  expect(highlighted()).toEqual([1]);
});
