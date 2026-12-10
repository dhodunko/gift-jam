import Phaser from "phaser";
import { createGame } from "./core";
import { getLevel } from "./levels";
import { createMeta, type SaveStore } from "./meta";
import { BootScene, MenuScene, LevelMapScene, GameScene, configureScenes } from "./scenes";
import * as popups from "./ui";
import { installCheats } from "./cheats";

function saveStorage(): SaveStore {
  try {
    return window.localStorage;
  } catch {
    const records = new Map<string, string>();
    return {
      getItem: key => records.get(key) ?? null,
      setItem: (key, value) => { records.set(key, value); },
    };
  }
}

configureScenes({
  createGame,
  getLevel: id => getLevel(id, true),
  meta: createMeta(saveStorage()),
  ui: popups,
  atlasAvailable: true,
});

new Phaser.Game({
  audio: { noAudio: true },
  type: Phaser.AUTO,
  parent: "game",
  backgroundColor: "#f3d9b1",
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: 390,
    height: 844,
  },
  scene: [BootScene, MenuScene, LevelMapScene, GameScene],
});

installCheats();
