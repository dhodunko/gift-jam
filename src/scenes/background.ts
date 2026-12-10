import Phaser from "phaser";
import { HEIGHT, WIDTH } from "./geometry";
import { sprite } from "./presentation";
import type { LevelBackground } from "./levelBackground";

export const BACKDROP = "cozy-workshop-backdrop";
const FLAKE = "cozy-workshop-flake";
const SNOW_LIMIT = 60;

export const LEVEL_BACKDROPS = {
  warm: BACKDROP,
  night: "level_bg_night",
  snow: "level_bg_snow",
};

/** Adds scene-owned workshop art behind the UI. Pause the returned emitter alongside scene FX. */
export function addWorkshopBackground(scene: Phaser.Scene): Phaser.GameObjects.Particles.ParticleEmitter {
  addWorkshopBackdrop(scene);
  addWorkshopTree(scene);
  return addWorkshopSnow(scene);
}

export function addWorkshopBackdrop(scene: Phaser.Scene, backdrop = BACKDROP): void {
  if (scene.textures.exists(backdrop)) {
    // The backdrop is opaque. Avoid painting a second full-screen camera fill.
    scene.cameras.main.setBackgroundColor("rgba(0,0,0,0)");
    scene.add.image(0, 0, backdrop).setOrigin(0).setDisplaySize(WIDTH, HEIGHT).setDepth(-100);
  } else scene.cameras.main.setBackgroundColor(0xe9b781);
}

export function addWorkshopTree(scene: Phaser.Scene): Phaser.GameObjects.Image {
  const tree = sprite(scene, "tree", 37, HEIGHT - 45);
  return tree.setScale(70 / tree.height).setDepth(-98);
}

export function addWorkshopSnow(scene: Phaser.Scene, limit = SNOW_LIMIT, variant: LevelBackground = "warm"): Phaser.GameObjects.Particles.ParticleEmitter {
  const density = Math.ceil(scene.cameras.main.zoom);
  const flake = variant === "snow" ? `${FLAKE}-blue` : FLAKE;
  if (!scene.textures.exists(flake)) {
    const texture = scene.textures.createCanvas(flake, 8 * density, 8 * density)!;
    const ctx = texture.getContext();
    ctx.scale(density, density);
    const glow = ctx.createRadialGradient(4, 4, 1, 4, 4, 4);
    const tint = variant === "snow" ? "#adddff" : "#fffaf0";
    glow.addColorStop(0, tint);
    glow.addColorStop(1, `${tint}00`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 8, 8);
    texture.refresh();
  }
  return scene.add.particles(0, 0, flake, {
    x: { min: 0, max: WIDTH }, y: -8,
    speedX: { min: -13, max: 13 }, speedY: { min: 64, max: 92 },
    lifespan: 10100, scale: { min: 0.32 / density, max: 0.8 / density }, alpha: { start: 0.85, end: 0.3 },
    frequency: 190, reserve: limit, maxAliveParticles: limit,
    advance: 6800,
  }).setDepth(-99);
}
