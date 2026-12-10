import Phaser from "phaser";
import { createGame } from "./core";
import { getLevel } from "./levels";
import { createMeta, type SaveStore } from "./meta";
import { BootScene, ComicScene, MenuScene, LevelMapScene, GameScene, configureScenes } from "./scenes";
import { HEIGHT, WIDTH } from "./scenes/geometry";
import { RenderCamera } from "./scenes/renderCamera";
import { selectRenderScale } from "./scenes/renderScale";
import * as popups from "./ui";
import { getLocale, initLocale, onLocaleChange, t } from "./i18n";
import { installCheats } from "./cheats";
import { installViewportRefresh } from "./web/viewport";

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

async function start(): Promise<void> {
  const meta = createMeta(saveStorage());
  await initLocale(meta.state().settings.locale, navigator.languages, locale => meta.setLocale(locale));
  document.documentElement.lang = getLocale();
  onLocaleChange(locale => { document.documentElement.lang = locale; });

  configureScenes({
    createGame,
    getLevel: id => {
      const level = getLevel(id);
      return { ...level, name: t(level.name) };
    },
    meta,
    ui: popups,
    atlasAvailable: true,
  });

  const { hardwareConcurrency, deviceMemory } = navigator as Navigator & { deviceMemory?: number };
  const renderScale = selectRenderScale(window.devicePixelRatio, hardwareConcurrency, deviceMemory);
  const touchDevice = window.matchMedia?.("(pointer: coarse)").matches === true && navigator.maxTouchPoints > 0;

  const game = new Phaser.Game({
    audio: { noAudio: true },
    type: Phaser.AUTO,
    disablePreFX: touchDevice,
    parent: "game",
    backgroundColor: "#f3d9b1",
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
      width: Math.round(WIDTH * renderScale),
      height: Math.round(HEIGHT * renderScale),
    },
    callbacks: { postBoot: installViewportRefresh },
    plugins: { scene: [{ key: "renderCamera", plugin: RenderCamera }] },
    scene: [BootScene, ComicScene, MenuScene, LevelMapScene, GameScene],
  });

  installCheats(game);
}

void start();
