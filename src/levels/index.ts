import { copyGift } from "../core/board";
import type { LevelData } from "../shared/types";
import level01 from "../../levels/level-01.json";
import level02 from "../../levels/level-02.json";
import level03 from "../../levels/level-03.json";
import level04 from "../../levels/level-04.json";
import level05 from "../../levels/level-05.json";
import level06 from "../../levels/level-06.json";
import level07 from "../../levels/level-07.json";
import level08 from "../../levels/level-08.json";
import level09 from "../../levels/level-09.json";
import level10 from "../../levels/level-10.json";
import level11 from "../../levels/level-11.json";
import level12 from "../../levels/level-12.json";
import level13 from "../../levels/level-13.json";
import level14 from "../../levels/level-14.json";
import level15 from "../../levels/level-15.json";
import level16 from "../../levels/level-16.json";
import level17 from "../../levels/level-17.json";
import level18 from "../../levels/level-18.json";
import level19 from "../../levels/level-19.json";
import level20 from "../../levels/level-20.json";
import level21 from "../../levels/level-21.json";
import level22 from "../../levels/level-22.json";
import level23 from "../../levels/level-23.json";
import level24 from "../../levels/level-24.json";
import level25 from "../../levels/level-25.json";
import level26 from "../../levels/level-26.json";
import level27 from "../../levels/level-27.json";
import level28 from "../../levels/level-28.json";
import level29 from "../../levels/level-29.json";
import level30 from "../../levels/level-30.json";

interface CampaignLevel extends LevelData {
  twist?: Pick<LevelData, "goals" | "spawns" | "solution"> & { timeLimit: number };
}

const campaign: readonly CampaignLevel[] = [
  level01, level02, level03, level04, level05, level06,
  level07, level08, level09, level10, level11, level12,
  level13, level14, level15, level16, level17, level18,
  level19, level20, level21, level22, level23, level24,
  level25, level26, level27, level28, level29, level30,
];

export function getLevel(id: number, enableTwist = false): LevelData {
  if (!Number.isInteger(id) || id < 1 || id > campaign.length) {
    throw new RangeError(`Level id must be an integer from 1 to ${campaign.length}: ${id}`);
  }

  const source = campaign[id - 1];
  const variant = enableTwist && source.twist ? source.twist : source;
  const level: LevelData = {
    id: source.id,
    name: source.name,
    grid: source.grid.slice(),
    gifts: source.gifts.map(copyGift),
    exits: source.exits.map((exit) => ({ ...exit })),
    timeLimit: variant.timeLimit,
  };

  if (variant.goals) level.goals = variant.goals.map((goal) => ({ ...goal }));
  if (variant.spawns) level.spawns = variant.spawns.map(({ gift }) => ({ gift: copyGift(gift) }));
  if (variant.solution) level.solution = variant.solution.map((move) => move.to ? { ...move, to: { ...move.to } } : { ...move });

  return level;
}
