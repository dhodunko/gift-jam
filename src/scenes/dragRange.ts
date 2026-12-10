import { Axis, Side, type GameState, type GiftState, type LevelData } from "../shared/types";
import { exitFace } from "./geometry";

interface DragLimit {
  cells: number;
  canExit: boolean;
}

export interface DragRange {
  negative: DragLimit;
  positive: DragLimit;
}

/** Measure how far the full gift can travel in either direction along one axis. */
export function dragRange(
  level: LevelData, state: GameState, gift: GiftState, horizontal: boolean,
): DragRange {
  return {
    negative: limit(level, state, gift, horizontal ? Side.Left : Side.Top),
    positive: limit(level, state, gift, horizontal ? Side.Right : Side.Bottom),
  };
}

function limit(level: LevelData, state: GameState, gift: GiftState, side: Side): DragLimit {
  const horizontal = side === Side.Left || side === Side.Right;
  if (gift.delivered || (horizontal ? gift.axis === Axis.Vertical : gift.axis === Axis.Horizontal)) {
    return { cells: 0, canExit: false };
  }

  const forward = side === Side.Right || side === Side.Bottom;
  const step = forward ? 1 : -1;
  const lane = horizontal ? gift.y : gift.x;
  const end = lane + (horizontal ? gift.h : gift.w);
  let leading = horizontal ? gift.x : gift.y;
  if (forward) leading += (horizontal ? gift.w : gift.h) - 1;
  let cells = 0;

  // A one-cell shift only enters a new strip along the leading edge.
  for (;;) {
    const next = leading + step;
    for (let i = lane; i < end; i++) {
      const x = horizontal ? next : i;
      const y = horizontal ? i : next;
      if (level.grid[y]?.[x] !== "." || state.gifts.some(other => other.id !== gift.id && !other.delivered
        && x >= other.x && x < other.x + other.w && y >= other.y && y < other.y + other.h)) {
        const canExit = level.exits.some(exit => exit.side === side && exit.color === gift.color
          && exit.offset <= lane && end <= exit.offset + exit.width && exitFace(level.grid, exit) === leading);
        return { cells, canExit };
      }
    }
    leading = next;
    cells++;
  }
}
