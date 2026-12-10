import type Phaser from "phaser";
import { onLocaleChange, t } from "../i18n";
import { fitText } from "../i18n/fitText";
import { audio } from "./audio/AudioBus";
import { MENU_ATLAS } from "../ui/menuPopups";
import economy from "../meta/economy.json";
import { label } from "./presentation";

export const FURNITURE_ATLAS = "furniture";
const { treeStage, maxStage } = economy.demoBalance.decoration;
const FURNITURE_LAYERS = [
  { stage: 8, frame: "furniture_shelf_lamp", x: 6, y: 176 },
  { stage: 8, frame: "furniture_lamp_glow", x: 6, y: 176 },
  { stage: 6, frame: "furniture_fireplace", x: 321, y: 416 },
  { stage: 6, frame: "furniture_fireplace_glow", x: 321, y: 416 },
  { stage: 5, frame: "furniture_armchair", x: 1, y: 431 },
  { stage: 7, frame: "furniture_gifts_pile", x: 220, y: 502 },
];
const REVEAL_CENTERS = [
  { x: 195, y: 461 }, { x: 195, y: 342 }, { x: 195, y: 342 }, { x: 195, y: 183 },
  { x: 35, y: 472 }, { x: 355, y: 477 }, { x: 258, y: 521 }, { x: 36, y: 209 },
];

export function menuArt(scene: Phaser.Scene, frame: string, x: number, y: number): Phaser.GameObjects.Image {
  return scene.add.image(x, y, MENU_ATLAS, frame).setOrigin(0, 0).setScale(0.5);
}

function addWindowSnow(scene: Phaser.Scene, reduceMotion: boolean) {
  const key = "menu-window-snow";
  const glass = scene.make.graphics({}, false);
  if (!scene.textures.exists(key)) {
    glass.fillStyle(0xffffff).fillCircle(1.5, 1.5, 1.5).fillCircle(5, 1, 1).generateTexture(key, 8, 4);
    const texture = scene.textures.get(key);
    texture.add("near", 0, 0, 0, 3, 3);
    texture.add("far", 0, 4, 0, 2, 2);
    glass.clear();
  }

  // The arch and mullions are baked into the background. Trace the glass inside them.
  const centerX = 195;
  const springY = 244;
  const radius = 125;
  glass.fillStyle(0xffffff).beginPath();
  for (const [left, right] of [[70, 116], [122, 268], [274, 320]]) {
    const start = -Math.acos((left - centerX) / radius);
    const end = -Math.acos((right - centerX) / radius);
    glass.moveTo(left, 261).arc(centerX, springY, radius, start, end)
      .lineTo(right, 261).closePath();
  }
  glass.fillPath();
  glass.fillRect(67, 267, 49, 175).fillRect(122, 267, 146, 175).fillRect(274, 267, 49, 175);
  const layer = scene.add.blitter(0, 0, key).setDepth(-1.95).setVisible(!reduceMotion);
  layer.setMask(glass.createGeometryMask());
  const flakes = Array.from({ length: 42 }, (_, index) => {
    const near = index % 3 === 0;
    const x = 64 + Math.random() * 262;
    const y = 116 + Math.random() * 330;
    const image = layer.create(Math.round(x), Math.round(y), near ? "near" : "far").setAlpha(near ? 0.78 : 0.52);
    return { image, x, y, phase: Math.random() * Math.PI * 2, speed: near ? 25 : 14, sway: near ? 7 : 4 };
  });
  let suspended = false;
  let elapsed = 0;
  const update = (_time: number, delta: number) => {
    if (reduceMotion || suspended) return;
    const seconds = Math.min(delta, 50) / 1000;
    elapsed += seconds;
    for (let i = 0; i < flakes.length; i++) {
      const flake = flakes[i];
      flake.y += flake.speed * seconds;
      if (flake.y > 446) flake.y -= 330;
      flake.image.setPosition(Math.round(flake.x + flake.sway * Math.sin(elapsed + flake.phase)), Math.round(flake.y));
    }
  };
  scene.events.on("update", update);
  layer.once("destroy", () => {
    scene.events.off("update", update);
    layer.clearMask(true);
    glass.destroy();
  });
  return {
    setReducedMotion(reduced: boolean) {
      reduceMotion = reduced;
      layer.setVisible(!reduced);
    },
    suspend(hidden: boolean) { suspended = hidden; },
  };
}

export function addMenuTree(scene: Phaser.Scene, stage: number, reduceMotion: boolean) {
  const snow = addWindowSnow(scene, reduceMotion);
  const stages = Array.from({ length: maxStage + 1 }, (): Phaser.GameObjects.Image[] => []);
  const layerOrder = new Map<Phaser.GameObjects.Image, number>();
  let treeLayers = 0;
  const layer = (unlock: number, frame: string, x: number, y: number) => {
    const depth = -1 + treeLayers++ * 0.05;
    const image = menuArt(scene, frame, x, y).setDepth(depth);
    layerOrder.set(image, depth);
    if (unlock > 0) {
      image.setVisible(stage >= unlock);
      stages[unlock].push(image);
    }
    return image;
  };

  const furniture = scene.textures.exists(FURNITURE_ATLAS) ? scene.textures.get(FURNITURE_ATLAS) : undefined;
  let hearthGlow: Phaser.GameObjects.Image | undefined;
  let lampGlow: Phaser.GameObjects.Image | undefined;
  for (const [index, prop] of FURNITURE_LAYERS.entries()) {
    if (!furniture?.has(prop.frame)) continue;
    const depth = -1.9 + index * 0.05;
    const image = scene.add.image(prop.x, prop.y, FURNITURE_ATLAS, prop.frame)
      .setOrigin(0).setScale(0.5).setDepth(depth).setVisible(stage >= prop.stage);
    stages[prop.stage].push(image);
    layerOrder.set(image, depth);
    if (prop.frame === "furniture_fireplace_glow") hearthGlow = image;
    if (prop.frame === "furniture_lamp_glow") lampGlow = image;
  }

  layer(0, "tree_bare", 80, 189);
  layer(3, "garland_off", 95, 249);
  const lights = layer(3, "garland_lights", 95, 249);
  layer(2, "ornaments", 122, 240);
  const glow = layer(4, "star_glow", 143, 134);
  layer(4, "star", 169, 159);
  layer(1, "santa_with_gifts", 65, 437);
  layer(2, "mrs_claus", 267, 437);
  layer(0, "logo_plaque", 140, 47);
  const ribbon = layer(0, "ribbon", 100, 540).setVisible(stage >= treeStage);
  const ribbonText = label(scene, 195, 553.5, "", 12, "#fff0ce")
    .setDepth(ribbon.depth + 0.01).setVisible(ribbon.visible);
  const drawRibbonText = () => {
    ribbonText.setFontSize(12).setText(t("menu.decorFinished").replace("\n", " "));
    fitText(ribbonText, 150, 10);
  };
  drawRibbonText();
  scene.events.once("shutdown", onLocaleChange(drawRibbonText));

  const sparkles = scene.add.particles(0, 0, MENU_ATLAS, {
    frame: "star", emitting: false, reserve: 48, maxAliveParticles: 48,
    speed: { min: 35, max: 155 }, lifespan: { min: 260, max: 440 },
    scale: { start: 0.13, end: 0 }, alpha: { start: 1, end: 0 },
    rotate: { min: 0, max: 150 }, gravityY: 45, blendMode: "ADD",
  }).setDepth(12);
  const embers = hearthGlow && scene.add.particles(0, 0, MENU_ATLAS, {
    frame: "star", emitting: false, reserve: 16, maxAliveParticles: 16,
    speedX: { min: -11, max: 11 }, speedY: { min: -36, max: -18 },
    lifespan: { min: 230, max: 480 }, tint: 0xffae49,
    scale: { start: 0.045, end: 0 }, alpha: { start: 0.85, end: 0 }, blendMode: "ADD",
  }).setDepth(hearthGlow.depth + 0.025);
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
    if (stage >= 6 && hearthGlow) twinkles.push(scene.tweens.add({
      targets: hearthGlow, alpha: 0.48, duration: 310, ease: "Sine.InOut", yoyo: true, repeat: -1,
      onYoyo: () => embers?.explode(3, 355, 477),
    }));
    if (stage >= 8 && lampGlow) twinkles.push(scene.tweens.add({
      targets: lampGlow, alpha: 0.66, duration: 1300, ease: "Sine.InOut", yoyo: true, repeat: -1,
    }));
  };
  const stopTwinkles = () => {
    for (const tween of twinkles) tween.remove();
    twinkles.length = 0;
    lights.setAlpha(1);
    glow.setAlpha(1);
    hearthGlow?.setAlpha(1);
    lampGlow?.setAlpha(1);
  };
  twinkle();

  return {
    reveal(nextStage: number, done: () => void) {
      stopTwinkles();
      stage = nextStage;
      const images = stages[stage];
      for (const image of images) image.setAlpha(0).setVisible(true);
      if (stage !== treeStage && stage !== maxStage) audio.play("decoration_stage_up");
      if (stage >= 3) audio.play("decoration_accent");

      if (!reduceMotion) {
        for (const image of images) {
          image.setOrigin(0.5).setPosition(image.x + image.displayWidth / 2, image.y + image.displayHeight / 2)
            .setScale(0.34).setDepth(11);
        }
        dim.setVisible(true);
        const { x, y } = REVEAL_CENTERS[stage - 1];
        ring.setPosition(x, y).setScale(0.65).setAlpha(1).setVisible(true);
        flash.setAlpha(0.4).setVisible(true);
        scene.tweens.add({
          targets: ring, scale: 1.55, alpha: 0, duration: 440, ease: "Cubic.Out",
          onComplete: () => ring.setVisible(false),
        });
        scene.tweens.add({
          targets: flash, alpha: 0, duration: 180, ease: "Cubic.Out",
          onComplete: () => flash.setVisible(false),
        });
        const spread = stage > treeStage ? 22 : 58;
        sparkles.explode(14, x - spread, y);
        sparkles.explode(14, x, y - 30);
        sparkles.explode(14, x + spread, y);
        camera.shake(135, 0.002);
        scene.tweens.add({
          targets: camera, zoomX: camera.zoomX * 1.03, zoomY: camera.zoomY * 1.03,
          duration: 150, ease: "Sine.InOut", yoyo: true,
        });
      }
      if (images.length === 0) {
        scene.time.delayedCall(reduceMotion ? 230 : 450, finish);
        return;
      }
      scene.tweens.add({
        targets: images,
        alpha: { value: 1, duration: reduceMotion ? 230 : 200, ease: "Sine.Out" },
        scale: { value: 0.5, duration: reduceMotion ? 230 : 450, ease: reduceMotion ? "Linear" : "Back.Out" },
        onComplete: finish,
      });
      function finish() {
        for (const image of images) {
          if (!reduceMotion) {
            image.setOrigin(0).setPosition(image.x - image.displayWidth / 2, image.y - image.displayHeight / 2);
          }
          image.setDepth(layerOrder.get(image)!);
        }
        dim.setVisible(false);
        if (stage >= treeStage) {
          ribbon.setVisible(true);
          ribbonText.setVisible(true);
        }
        if (stage === treeStage || stage === maxStage) audio.play("tree_completed");
        twinkle();
        done();
      }
    },
    sparkleAt(x: number, y: number) {
      if (!reduceMotion) sparkles.explode(6, x, y);
    },
    setReducedMotion(reduced: boolean) {
      if (reduced === reduceMotion) return;
      reduceMotion = reduced;
      snow.setReducedMotion(reduced);
      if (reduced) {
        stopTwinkles();
        sparkles.killAll();
        embers?.killAll();
      } else twinkle();
    },
    suspend(hidden: boolean) {
      snow.suspend(hidden);
      if (hidden) {
        sparkles.pause();
        embers?.pause();
        camera.shakeEffect.reset();
      } else {
        sparkles.resume();
        embers?.resume();
      }
    },
  };
}
