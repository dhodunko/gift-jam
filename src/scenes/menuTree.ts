import type Phaser from "phaser";
import { audio } from "./audio/AudioBus";
import { MENU_ATLAS } from "../ui/menuPopups";

export function menuArt(scene: Phaser.Scene, frame: string, x: number, y: number): Phaser.GameObjects.Image {
  return scene.add.image(x, y, MENU_ATLAS, frame).setOrigin(0, 0).setScale(0.5);
}

export function addMenuTree(scene: Phaser.Scene, stage: number, reduceMotion: boolean) {
  const stages: Phaser.GameObjects.Image[][] = [[], [], [], [], []];
  const layerOrder = new Map<Phaser.GameObjects.Image, number>();
  const layer = (unlock: number, frame: string, x: number, y: number) => {
    const depth = -1 + layerOrder.size * 0.05;
    const image = menuArt(scene, frame, x, y).setDepth(depth);
    layerOrder.set(image, depth);
    if (unlock > 0) {
      image.setOrigin(0.5).setPosition(x + image.displayWidth / 2, y + image.displayHeight / 2);
      image.setVisible(stage >= unlock);
      stages[unlock].push(image);
    }
    return image;
  };

  layer(0, "tree_bare", 80, 189);
  layer(3, "garland_off", 95, 249);
  const lights = layer(3, "garland_lights", 95, 249);
  layer(2, "ornaments", 122, 240);
  const glow = layer(4, "star_glow", 143, 134);
  layer(4, "star", 169, 159);
  layer(1, "santa_with_gifts", 65, 437);
  layer(2, "mrs_claus", 267, 437);
  layer(0, "logo_plaque", 140, 47);
  layer(4, "ribbon", 100, 540);

  const sparkles = scene.add.particles(0, 0, MENU_ATLAS, {
    frame: "star", emitting: false, reserve: 48, maxAliveParticles: 48,
    speed: { min: 35, max: 155 }, lifespan: { min: 320, max: 620 },
    scale: { start: 0.13, end: 0 }, alpha: { start: 1, end: 0 },
    rotate: { min: 0, max: 150 }, gravityY: 45, blendMode: "ADD",
  }).setDepth(12);
  const dim = scene.add.rectangle(195, 422, 430, 900, 0x000000, 0.3).setDepth(10).setVisible(false);
  const flash = scene.add.rectangle(195, 422, 430, 900, 0xffd67a).setDepth(13).setVisible(false);
  const ring = scene.add.graphics().lineStyle(2, 0xffdf88, 0.8).strokeEllipse(0, 0, 142, 84)
    .lineStyle(6, 0xffca62, 0.25).strokeEllipse(0, 0, 150, 92).setDepth(12).setVisible(false);
  const twinkles: Phaser.Tweens.Tween[] = [];
  const camera = scene.cameras.main;

  const twinkle = () => {
    if (reduceMotion) return;
    if (stage >= 3) twinkles.push(scene.tweens.add({
      targets: lights, alpha: 0.55, duration: 1550, ease: "Sine.InOut", yoyo: true, repeat: -1,
    }));
    if (stage >= 4) twinkles.push(scene.tweens.add({
      targets: glow, alpha: 0.5, duration: 1900, ease: "Sine.InOut", yoyo: true, repeat: -1,
      onYoyo: () => sparkles.explode(4, 195, 185),
    }));
  };
  const stopTwinkles = () => {
    for (const tween of twinkles) tween.remove();
    twinkles.length = 0;
    lights.setAlpha(1);
    glow.setAlpha(1);
  };
  twinkle();

  return {
    reveal(nextStage: number, done: () => void) {
      stopTwinkles();
      stage = nextStage;
      const images = stages[stage];
      for (const image of images) image.setAlpha(0).setVisible(true);
      if (stage < 4) audio.play("decoration_stage_up");
      if (stage >= 3) audio.play("decoration_accent");

      if (!reduceMotion) {
        for (const image of images) image.setScale(0.34).setDepth(11);
        dim.setVisible(true);
        const accentY = stage === 4 ? 183 : stage === 1 ? 461 : 342;
        ring.setPosition(195, accentY).setScale(0.65).setAlpha(1).setVisible(true);
        flash.setAlpha(0.4).setVisible(true);
        scene.tweens.add({
          targets: ring, scale: 1.55, alpha: 0, duration: 440, ease: "Cubic.Out",
          onComplete: () => ring.setVisible(false),
        });
        scene.tweens.add({
          targets: flash, alpha: 0, duration: 180, ease: "Cubic.Out",
          onComplete: () => flash.setVisible(false),
        });
        sparkles.explode(14, 137, accentY);
        sparkles.explode(14, 195, accentY - 30);
        sparkles.explode(14, 253, accentY);
        camera.shake(135, 0.002);
        scene.tweens.add({
          targets: camera, zoomX: camera.zoomX * 1.03, zoomY: camera.zoomY * 1.03,
          duration: 150, ease: "Sine.InOut", yoyo: true,
        });
      }
      scene.tweens.add({
        targets: images,
        alpha: { value: 1, duration: reduceMotion ? 230 : 200, ease: "Sine.Out" },
        scale: { value: 0.5, duration: reduceMotion ? 230 : 450, ease: reduceMotion ? "Linear" : "Back.Out" },
        onComplete: () => {
          for (const image of images) image.setDepth(layerOrder.get(image)!);
          dim.setVisible(false);
          if (stage === 4) audio.play("tree_completed");
          twinkle();
          done();
        },
      });
    },
    sparkleAt(x: number, y: number) {
      if (!reduceMotion) sparkles.explode(6, x, y);
    },
    setReducedMotion(reduced: boolean) {
      if (reduced === reduceMotion) return;
      reduceMotion = reduced;
      if (reduced) {
        stopTwinkles();
        sparkles.killAll();
      } else twinkle();
    },
    suspend(hidden: boolean) {
      if (hidden) {
        sparkles.pause();
        camera.shakeEffect.reset();
      } else sparkles.resume();
    },
  };
}
