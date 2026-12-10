import type { Game, LevelData } from "../shared/types";
import type { Meta } from "../meta";
export type { Meta, ClearReward } from "../meta";
export type { Popup } from "../ui";

export type PopupFunctions = typeof import("../ui");

export interface ScenePorts {
  createGame(level: LevelData): Game;
  getLevel(id: number): LevelData;
  meta: Meta;
  ui: PopupFunctions;
  atlasAvailable: boolean;
}

let configured: ScenePorts | undefined;

export function configureScenes(ports: ScenePorts): void {
  configured = ports;
}

export function scenePorts(): ScenePorts {
  if (!configured) throw new Error("Configure scene ports before starting Gift Jam");
  return configured;
}
