import { createGame } from "../core";
import { t } from "../i18n";
import { createMeta } from "../meta";
import { GiftColor, Side } from "../shared/types";
import type { LevelData } from "../shared/types";
import { fixturePopups } from "./fixturePopups";
import type { ScenePorts } from "./ports";

function getLevel(id: number): LevelData {
  return {
    id, name: id === 1 ? t("fixture.firstGifts") : t("fixture.workshop"),
    grid: [" .... ", "......", "..#...", id === 2 ? "....#." : "......", " .... "],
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

const records = new Map<string, string>();

export const fixturePorts: ScenePorts = {
  createGame, getLevel, ui: fixturePopups, atlasAvailable: false,
  meta: createMeta({
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => { records.set(key, value); },
  }),
};
