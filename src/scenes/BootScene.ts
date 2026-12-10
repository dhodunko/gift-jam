import Phaser from "phaser";
import backdropUrl from "./workshop-backdrop.png";
import { addWorkshopBackground, BACKDROP } from "./background";
import { HEIGHT, WIDTH } from "./geometry";
import { scenePorts } from "./ports";
import { frameFor, label, sprite } from "./presentation";
import { watchScene } from "./sceneFlow";
import { FURNITURE_ATLAS } from "./menuTree";
import { paintPill, WORKSHOP_INK, workshopLogo } from "./workshopControls";
import { MENU_ATLAS } from "../ui/menuPopups";
import { preloadDialogAtlas } from "../ui/dialogButtons";

export class BootScene extends Phaser.Scene {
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
    label(this, WIDTH / 2, 505, "Готуємо майстерню…", 19, WORKSHOP_INK);
    label(this, WIDTH / 2, HEIGHT - 43, `Збірка ${__BUILD__}`, 14, WORKSHOP_INK);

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
    const progress = (value: number) => animate(value * 0.88, 150);
    const complete = () => {
      this.load.off(Phaser.Loader.Events.PROGRESS, progress);
      if (this.textures.exists("workshop")) {
        logo.destroy();
        workshopLogo(this, WIDTH / 2, 287, 290);
        const art = frameFor(this, "sleigh");
        sleigh.setTexture(art.key, art.frame).setScale(71 / sleigh.width);
      }
      animate(1, 360);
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
    preloadDialogAtlas(this);
    this.load.atlas(FURNITURE_ATLAS, `${assets}furniture.png`, `${assets}furniture.json`);
    if (scenePorts().atlasAvailable) {
      this.load.atlas("workshop", `${assets}workshop.png`, `${assets}workshop.json`);
      this.load.json("workshop-theme", `${assets}theme.json`);
    }
  }

  create(): void {
    const debugMap = import.meta.env.DEV && new URLSearchParams(window.location.search).get("map") === "1";
    this.time.delayedCall(510, () => this.scene.start(debugMap ? "LevelMap" : "Menu"));
  }
}
