import Phaser from "phaser";
import { HEIGHT, WIDTH } from "./geometry";
import { sprite } from "./presentation";

export const BACKDROP = "cozy-workshop-backdrop";
const FLAKE = "cozy-workshop-flake";
const SNOW_LIMIT = 60;

/** Adds scene-owned workshop art behind the UI. Pause the returned emitter alongside scene FX. */
export function addWorkshopBackground(scene: Phaser.Scene): Phaser.GameObjects.Particles.ParticleEmitter {
  scene.cameras.main.setBackgroundColor(0xe9b781);
  if (scene.textures.exists(BACKDROP)) scene.add.image(0, 0, BACKDROP).setOrigin(0).setDisplaySize(WIDTH, HEIGHT).setDepth(-100);
  const tree = sprite(scene, "tree", 37, HEIGHT - 45);
  tree.setScale(70 / tree.height).setDepth(-98);

  const density = Math.ceil(scene.cameras.main.zoom);
  if (!scene.textures.exists(FLAKE)) {
    const texture = scene.textures.createCanvas(FLAKE, 8 * density, 8 * density)!;
    const ctx = texture.getContext();
    ctx.scale(density, density);
    const glow = ctx.createRadialGradient(4, 4, 1, 4, 4, 4);
    glow.addColorStop(0, "#fffaf0");
    glow.addColorStop(1, "#fffaf000");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 8, 8);
    texture.refresh();
  }
  return scene.add.particles(0, 0, FLAKE, {
    x: { min: 0, max: WIDTH }, y: -8,
    speedX: { min: -13, max: 13 }, speedY: { min: 64, max: 92 },
    lifespan: 10100, scale: { min: 0.32 / density, max: 0.8 / density }, alpha: { start: 0.85, end: 0.3 },
    frequency: 190, reserve: SNOW_LIMIT, maxAliveParticles: SNOW_LIMIT,
    advance: 6800,
  }).setDepth(-99);
}
