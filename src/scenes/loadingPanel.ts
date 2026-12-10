import Phaser from "phaser";
import { t } from "../i18n";
import { BACKDROP } from "./background";
import { HEIGHT, WIDTH } from "./geometry";
import { label } from "./presentation";
import { paintPill, WORKSHOP_INK } from "./workshopControls";

export function showLoadingPanel(scene: Phaser.Scene): void {
  if (scene.load.list.size === 0) return;

  const backdrop = scene.textures.exists(BACKDROP)
    ? scene.add.image(0, 0, BACKDROP).setOrigin(0).setDisplaySize(WIDTH, HEIGHT)
    : scene.add.rectangle(0, 0, WIDTH, HEIGHT, 0xf3d9b1).setOrigin(0);
  const track = scene.add.graphics();
  paintPill(track, WIDTH / 2, HEIGHT / 2, 230, 76);
  const fill = scene.add.rectangle(WIDTH / 2 - 90, HEIGHT / 2 + 15, 180, 4, 0xad3b41)
    .setOrigin(0, 0.5).setScale(0, 1);
  const caption = label(scene, WIDTH / 2, HEIGHT / 2 - 9, t("boot.loading"), 19, WORKSHOP_INK);
  const panel = scene.add.container(0, 0, [backdrop, track, fill, caption]);

  scene.load.on(Phaser.Loader.Events.PROGRESS, progress);
  scene.load.once(Phaser.Loader.Events.COMPLETE, complete);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);

  function progress(value: number): void { fill.setScale(value, 1); }
  function complete(): void {
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    cleanup();
    panel.destroy();
  }
  function cleanup(): void {
    scene.load.off(Phaser.Loader.Events.PROGRESS, progress);
    scene.load.off(Phaser.Loader.Events.COMPLETE, complete);
  }
}
