import type Phaser from "phaser";
import { audio } from "./audio/AudioBus";
import { MENU_ATLAS } from "../ui/menuPopups";

export function menuArt(scene: Phaser.Scene, frame: string, x: number, y: number): Phaser.GameObjects.Image {
  return scene.add.image(x, y, MENU_ATLAS, frame).setOrigin(0, 0).setScale(0.5);
}

export function addMenuTree(scene: Phaser.Scene, stage: number, revealStage: boolean, reduceMotion: boolean) {
  const newLayers: Phaser.GameObjects.Image[] = [];
  const layer = (unlock: number, frame: string, x: number, y: number) => {
    if (stage < unlock) return;
    const image = menuArt(scene, frame, x, y);
    if (revealStage && stage === unlock && !reduceMotion) {
      image.setOrigin(0.5).setPosition(x + image.displayWidth / 2, y + image.displayHeight / 2);
      image.setScale(0.46).setAlpha(0);
      newLayers.push(image);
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
  menuArt(scene, "logo_plaque", 140, 47);
  layer(4, "ribbon", 100, 540);

  const sparkles = scene.add.particles(0, 0, MENU_ATLAS, {
    frame: "star", emitting: false, reserve: 32, maxAliveParticles: 32,
    speed: { min: 35, max: 135 }, lifespan: { min: 370, max: 680 },
    scale: { start: 0.1, end: 0 }, alpha: { start: 1, end: 0 },
    rotate: { min: 0, max: 150 }, gravityY: 45, blendMode: "ADD",
  });
  const twinkles: Phaser.Tweens.Tween[] = [];
  let reveal: Phaser.Tweens.Tween | undefined;
  let revealStarted = false;
  const startReveal = () => {
    if (revealStarted || !revealStage) return;
    revealStarted = true;
    if (stage >= 1 && stage <= 3) audio.play("decoration_stage_up");
    if (stage === 3 || stage === 4) audio.play("decoration_accent");
  };
  const finishReveal = () => { if (revealStarted && stage === 4) audio.play("tree_completed"); };
  const twinkle = () => {
    if (reduceMotion || reveal) return;
    if (lights) twinkles.push(scene.tweens.add({
      targets: lights, alpha: 0.55, duration: 1550, ease: "Sine.InOut", yoyo: true, repeat: -1,
    }));
    if (glow) twinkles.push(scene.tweens.add({
      targets: glow, alpha: 0.5, duration: 1900, ease: "Sine.InOut", yoyo: true, repeat: -1,
      onYoyo: () => sparkles.explode(4, 195, 185),
    }));
  };

  if (newLayers.length) {
    reveal = scene.tweens.add({
      targets: newLayers, alpha: 1, scale: 0.5, duration: 520, ease: "Sine.Out", delay: 180,
      onStart: () => {
        startReveal();
        const accent = newLayers.find(image => image.frame.name === "star") ?? newLayers[0];
        sparkles.explode(26, accent.x, accent.y);
      },
      onComplete: () => { reveal = undefined; finishReveal(); twinkle(); },
    });
  } else {
    startReveal();
    finishReveal();
    twinkle();
  }

  return {
    setReducedMotion(reduced: boolean) {
      if (reduced === reduceMotion) return;
      reduceMotion = reduced;
      if (!reduced) { twinkle(); return; }
      if (reveal) {
        startReveal();
        finishReveal();
      }
      reveal?.remove();
      reveal = undefined;
      for (const image of newLayers) image.setAlpha(1).setScale(0.5);
      for (const tween of twinkles) tween.remove();
      twinkles.length = 0;
      lights?.setAlpha(1);
      glow?.setAlpha(1);
      sparkles.killAll();
    },
    suspend(hidden: boolean) {
      if (hidden) sparkles.pause();
      else sparkles.resume();
    },
  };
}
