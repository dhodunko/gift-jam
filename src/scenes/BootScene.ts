import { forcedLevelBackground } from "../cheats";
import { backgroundForLevel } from "./levelBackground";
import { t } from "../i18n";
import Phaser from "phaser";
import backdropUrl from "./workshop-backdrop.png";
import { addWorkshopBackground, BACKDROP } from "./background";
import { HEIGHT, LAST_LEVEL, WIDTH } from "./geometry";
import { scenePorts } from "./ports";
import { WORKSHOP_ATLAS, frameFor, label, sprite } from "./presentation";
import { watchScene } from "./sceneFlow";
import { paintPill, prepareGameTrim, WORKSHOP_INK, workshopLogo } from "./workshopControls";
import parcelsUrl from "./parcels.png";
import parcelsData from "./parcels.json";
import { PARCEL_ATLAS } from "./giftTexture";
import { prepareBoardTextures, prepareTable } from "./boardView";
import { playLevel } from "./playLevel";
import { MENU_ATLAS } from "../ui/menuPopups";

export class BootScene extends Phaser.Scene {
  private paintProgress?: (value: number, duration: number) => void;

  constructor() {
    super({ key: "Boot", pack: { files: [{ type: "image", key: BACKDROP, url: backdropUrl }] } });
  }

  preload(): void {
    const parent = this.scale.parent;
    if (parent instanceof HTMLElement) {
      parent.style.margin = "env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
      parent.style.width = "calc(100vw - env(safe-area-inset-left) - env(safe-area-inset-right))";
      parent.style.height = "calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom))";
      this.scale.getParentBounds();
      this.scale.refresh();
    }
    const snow = addWorkshopBackground(this);
    const logo = workshopLogo(this, WIDTH / 2, 287, 290);
    const track = this.add.graphics();
    paintPill(track, WIDTH / 2, 463, 266, 24);
    const fill = this.add.graphics();
    const sleigh = sprite(this, "sleigh", 80, 451).setOrigin(0.5, 1);
    sleigh.setScale(71 / sleigh.width);
    label(this, WIDTH / 2, 505, t("boot.loading"), 19, WORKSHOP_INK);
    label(this, WIDTH / 2, HEIGHT - 43, t("common.build", { build: __BUILD__ }), 14, WORKSHOP_INK);

    const meter = { value: 0 };
    let progressTween: Phaser.Tweens.Tween | undefined;
    const draw = () => {
      const width = 256 * meter.value;
      fill.clear();
      if (width > 0) {
        const radius = Math.min(7, width / 2);
        fill.fillStyle(0xad3b41).fillRoundedRect(67, 456, width, 14, radius);
        if (width > 10) fill.fillStyle(0xf4977f).fillRoundedRect(71, 458, width - 8, 2, 1);
      }
      sleigh.x = 80 + 231 * meter.value;
    };
    const animate = (value: number, duration: number) => {
      progressTween?.remove();
      progressTween = this.tweens.add({
        targets: meter, value, duration, ease: "Sine.Out", onUpdate: draw,
      });
    };
    this.paintProgress = animate;
    const progress = (value: number) => animate(value * 0.65, 150);
    const complete = () => {
      this.load.off(Phaser.Loader.Events.PROGRESS, progress);
      if (this.textures.exists(WORKSHOP_ATLAS)) {
        logo.destroy();
        workshopLogo(this, WIDTH / 2, 287, 290);
        const art = frameFor(this, "sleigh");
        sleigh.setTexture(art.key, art.frame).setScale(71 / sleigh.width);
      }
      animate(0.65, 150);
    };
    this.load.on(Phaser.Loader.Events.PROGRESS, progress);
    this.load.once(Phaser.Loader.Events.COMPLETE, complete);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.load.off(Phaser.Loader.Events.PROGRESS, progress);
      this.load.off(Phaser.Loader.Events.COMPLETE, complete);
    });
    watchScene(this, suspended => { if (suspended) snow.pause(); else snow.resume(); });
    const assets = `${import.meta.env.BASE_URL}assets/`;
    this.load.atlas(MENU_ATLAS, `${assets}menu.png`, `${assets}menu.json`);
    this.load.atlas(PARCEL_ATLAS, parcelsUrl, parcelsData);
    if (scenePorts().atlasAvailable) {
      this.load.atlas(WORKSHOP_ATLAS, `${assets}workshop.png?v=2`, `${assets}workshop.json`);
      this.load.json("workshop-theme", `${assets}theme.json`);
    }
  }

  create(): void {
    const debugMap = import.meta.env.DEV && new URLSearchParams(window.location.search).get("map") === "1";
    const target = debugMap ? "LevelMap" : "Menu";
    const current = scenePorts().meta.currentLevel();
    const jobs: (() => void)[] = [
      () => {
        for (const frame of ["tree", "santa", "reindeer", "snowman", "coin", "spark", "snow", "star",
          "sleigh-0", "sleigh-1", "sack-0", "sack-1", "elf-idle", "elf-pack", "elf-cheer"]) frameFor(this, frame);
        if (current !== null) prepareGameTrim(this, forcedLevelBackground() ?? backgroundForLevel(current));
      },
    ];
    if (current !== null) {
      for (let id = current; id <= Math.min(current + 1, LAST_LEVEL); id++) {
        const { level } = playLevel(id);
        jobs.push(() => prepareTable(this, level), () => prepareBoardTextures(this, level));
      }
    }
    let next = 0;
    const warm = () => {
      jobs[next++]();
      this.paintProgress?.(0.65 + 0.35 * next / jobs.length, 32);
      if (next < jobs.length) this.time.delayedCall(0, warm);
      else {
        // Keep Boot visible while the destination loads its own atlases.
        const events = this.scene.get(target).sys.events;
        const done = () => this.scene.stop();
        events.once(Phaser.Scenes.Events.CREATE, done);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
          events.off(Phaser.Scenes.Events.CREATE, done);
          this.paintProgress = undefined;
        });
        this.scene.launch(target);
      }
    };
    this.time.delayedCall(0, warm);
  }
}
