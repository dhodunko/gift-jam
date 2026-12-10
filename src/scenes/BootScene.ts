import Phaser from "phaser";
import { WIDTH, HEIGHT } from "./geometry";
import { scenePorts } from "./ports";
import { backdrop, label } from "./presentation";
import { watchScene } from "./sceneFlow";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("Boot");
  }

  preload(): void {
    watchScene(this, () => {});
    backdrop(this);
    label(this, WIDTH / 2, 346, "Gift Jam", 58);
    label(this, WIDTH / 2, 408, "Готуємо майстерню…", 19);
    label(this, WIDTH / 2, HEIGHT - 75, `Збірка ${__BUILD__}`, 14);
    const meter = this.add.graphics();
    const draw = (progress: number) => {
      meter.clear().fillStyle(0x18252e).fillRoundedRect(72, 454, 246, 12, 6);
      if (progress > 0) meter.fillStyle(0xeac080).fillRoundedRect(72, 454, 246 * progress, 12, 6);
    };
    draw(0);
    this.load.on(Phaser.Loader.Events.PROGRESS, draw);
    const stopProgress = () => this.load.off(Phaser.Loader.Events.PROGRESS, draw);
    this.load.once(Phaser.Loader.Events.COMPLETE, () => { draw(1); stopProgress(); });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, stopProgress);
    if (scenePorts().atlasAvailable) {
      const assets = `${import.meta.env.BASE_URL}assets/`;
      this.load.atlas("workshop", `${assets}workshop.png`, `${assets}workshop.json`);
      this.load.json("workshop-theme", `${assets}theme.json`);
    }
  }

  create(): void {
    this.time.delayedCall(200, () => this.scene.start("Menu"));
  }
}
