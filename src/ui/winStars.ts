import type Phaser from "phaser";
import { WORKSHOP_ATLAS } from "../scenes/presentation";
import { audio } from "../scenes/audio/AudioBus";

const FALLBACK = "win-star";
const SIZE = 48;
const STAGGER_MS = 150;
const chimes = [undefined, "second_star", "third_star"] as const;

function starFrame(scene: Phaser.Scene): [string, string?] {
  if (scene.textures.exists("dialog") && scene.textures.get("dialog").has("corner_star")) return ["dialog", "corner_star"];
  if (scene.textures.exists("menu") && scene.textures.get("menu").has("star")) return ["menu", "star"];
  if (!scene.textures.exists(FALLBACK)) {
    const graphics = scene.make.graphics({}, false);
    const points = Array.from({ length: 10 }, (_, index) => {
      const angle = Math.PI * (index / 5 - 0.5);
      const radius = index % 2 === 0 ? 28 : 13;
      return { x: 32 + Math.cos(angle) * radius, y: 32 + Math.sin(angle) * radius };
    });
    graphics.fillStyle(0xffd975).fillPoints(points, true)
      .lineStyle(3, 0xb87118).strokePoints(points, true, true);
    graphics.generateTexture(FALLBACK, 64, 64);
    graphics.destroy();
  }
  return [FALLBACK];
}

export function drawWinStars(root: Phaser.GameObjects.Container, top: number, stars: number, reduceMotion: boolean) {
  const scene = root.scene;
  const star = starFrame(scene);
  const [sparkKey, sparkFrame] = scene.textures.exists(WORKSHOP_ATLAS) && scene.textures.get(WORKSHOP_ATLAS).has("spark")
    ? [WORKSHOP_ATLAS, "spark"] : star;
  const timers: Phaser.Time.TimerEvent[] = [];
  const targets: Phaser.GameObjects.GameObject[] = [];
  const y = top + 29;

  for (let index = 0; index < 3; index++) {
    const x = (index - 1) * 66;
    const slot = scene.add.image(x, y, ...star).setDisplaySize(SIZE, SIZE).setTint(0x866353).setAlpha(0.44);
    root.add(slot);
    if (index >= stars) continue;

    const ring = index === 2 && !reduceMotion
      ? scene.add.circle(x, y, 15).setStrokeStyle(2, 0xe9ad50).setScale(0.7).setAlpha(0)
      : undefined;
    if (ring) {
      root.add(ring);
      targets.push(ring);
    }
    const fill = scene.add.image(x, y, ...star).setDisplaySize(SIZE, SIZE);
    root.add(fill);
    if (reduceMotion) continue;

    const scale = fill.scaleX;
    fill.setVisible(false).setScale(scale * 0.55);
    const glints = [-1, 0, 1].map(direction => {
      const glint = scene.add.image(x + direction * 12, y - 8, sparkKey, sparkFrame).setDisplaySize(12, 12).setAlpha(0);
      root.add(glint);
      return glint;
    });
    targets.push(fill, ...glints);
    timers.push(scene.time.delayedCall(index * STAGGER_MS, () => {
      fill.setVisible(true);
      audio.play("decoration_accent", chimes[index]);
      if (ring) {
        ring.setAlpha(0.8);
        scene.tweens.add({ targets: ring, scale: 2.15, alpha: 0, duration: 260, ease: "Cubic.Out" });
      }
      scene.tweens.add({ targets: fill, scale, duration: 280, ease: "Back.Out" });
      glints.forEach((glint, glintIndex) => {
        glint.setAlpha(1);
        scene.tweens.add({
          targets: glint, x: x + (glintIndex - 1) * 28, y: y - (glintIndex === 1 ? 30 : 19),
          alpha: 0, duration: 300, ease: "Cubic.Out",
        });
      });
    }));
  }

  return () => {
    for (const timer of timers) timer.remove(false);
    scene.tweens.killTweensOf(targets);
  };
}
