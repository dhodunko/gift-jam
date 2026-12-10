import { SYSTEM_FONT, t } from "../i18n";
import { fitText } from "../i18n/fitText";
import type Phaser from "phaser";

const ATLAS = "dialog";
const MIN_HEIGHT = 48;
const CORNER_SIZE = 28;
const CORNER_OVERHANG = 8;
const VIDEO_TEXTURE = "dialog-video";
const VIDEO_WIDTH = 24;
const VIDEO_GAP = 8;
const corners = ["corner_holly", "corner_candy", "corner_star"] as const;
const frames = {
  positive: "btn_positive",
  neutral: "btn_neutral",
  negative: "btn_negative",
} as const;

export type DialogButtonTone = keyof typeof frames;
export type DialogElf = "dialog_elf_sad" | "dialog_elf_happy";

export function dialogButtonFrame(tone?: DialogButtonTone, primary = false) {
  return frames[tone ?? (primary ? "positive" : "neutral")];
}

export function preloadDialogAtlas(scene: Phaser.Scene) {
  if (scene.textures.exists(ATLAS)) return;
  // Vite expands keys without importing the public files or probing missing URLs.
  const files = Object.keys(import.meta.glob(["/public/assets/dialog.png", "/public/assets/dialog.json"]));
  if (files.length === 2) {
    const base = `${import.meta.env.BASE_URL}assets/dialog`;
    scene.load.atlas(ATLAS, `${base}.png`, `${base}.json`);
  }
}

export function dialogElf(scene: Phaser.Scene, frame: DialogElf) {
  if (scene.textures.exists(ATLAS) && scene.textures.get(ATLAS).has(frame)) {
    return scene.add.image(0, 0, ATLAS, frame).setDisplaySize(96, 96);
  }
}

function videoIcon(scene: Phaser.Scene) {
  if (!scene.textures.exists(VIDEO_TEXTURE)) {
    const graphics = scene.make.graphics({}, false);
    graphics.fillStyle(0x422835).fillRoundedRect(0, 0, 48, 36, 8)
      .fillStyle(0xfff4db).fillTriangle(19, 9, 19, 27, 33, 18);
    graphics.generateTexture(VIDEO_TEXTURE, 48, 36);
    graphics.destroy();
  }
  return scene.add.image(0, 0, VIDEO_TEXTURE).setDisplaySize(VIDEO_WIDTH, 18);
}

export function createDialogButton(
  scene: Phaser.Scene, root: Phaser.GameObjects.Container, width: number, index: number,
  action: { label: string; tone?: DialogButtonTone; primary?: boolean; checked?: boolean; video?: boolean },
  layout: "row" | "close" | "standard" | "switch" | "choice" | "reward" | "secondary" = "standard",
) {
  const toggle = layout === "switch";
  const close = layout === "close";
  const reward = layout === "reward";
  const secondary = layout === "secondary";
  const atlas = scene.textures.exists(ATLAS) ? scene.textures.get(ATLAS) : undefined;
  const frame = dialogButtonFrame(action.tone, action.primary);
  const neutral = frame === frames.neutral;
  const corner = corners[index % corners.length];
  const hasCorner = layout === "standard" && atlas?.has(corner);
  const video = (layout === "standard" || reward || secondary) && action.video ? videoIcon(scene) : undefined;
  const videoSpace = video ? VIDEO_WIDTH + VIDEO_GAP : 0;
  const leftAligned = layout === "row" || toggle;
  const textWidth = close ? width : width - (layout === "row" ? 128 : toggle ? 106 : hasCorner ? 44 : 28);
  const fontSize = reward ? 24 : layout === "row" || layout === "choice" || secondary ? 16 : 17;
  const label = scene.add.text(0, 0, action.label, {
    fontFamily: SYSTEM_FONT, fontSize, fontStyle: "bold",
    color: secondary ? "#745c4e" : neutral ? "#422835" : "#FFF4DB",
    align: leftAligned ? "left" : "center", resolution: Math.max(2, scene.cameras.main.zoom), lineSpacing: 3,
  }).setOrigin(leftAligned ? 0 : 0.5, 0.5);
  fitText(label, textWidth - videoSpace, 12);
  const height = Math.max(reward ? 64 : close || secondary ? 44 : toggle ? 52 : MIN_HEIGHT,
    Math.ceil(44 * scene.scale.displayScale.y / scene.cameras.main.zoomY), label.height + (close ? 4 : 16));
  const hit = scene.add.zone(0, 0, width, height).setScrollFactor(0);
  const graphics = scene.add.graphics();
  const renderer = scene.game.renderer;
  // Phaser's NineSlice renders on WebGL. Canvas uses the drawn background.
  const art = !toggle && !close && !secondary && atlas?.has(frame) && renderer && "gl" in renderer
    ? scene.add.nineslice(0, 0, ATLAS, frame, width * 2, height * 2, 32, 32, 32, 40).setScale(0.5)
    : undefined;
  const decoration = hasCorner
    ? scene.add.image((index % 2 === 0 ? -1 : 1) * (width / 2 - CORNER_SIZE / 2 + CORNER_OVERHANG), 0, ATLAS, corner)
      .setDisplaySize(CORNER_SIZE, CORNER_SIZE)
    : undefined;
  if (art) root.add(art);
  root.add(graphics);
  const glow = reward ? scene.add.graphics().setAlpha(0.45) : undefined;
  if (glow) root.add(glow);
  const state = toggle ? scene.add.text(0, 0, "", {
    fontFamily: SYSTEM_FONT, fontSize: 14, fontStyle: "bold", color: "#fff4db",
    resolution: Math.max(2, scene.cameras.main.zoom),
  }).setOrigin(0.5) : undefined;
  if (state) root.add(state);
  if (decoration) root.add(decoration);
  if (video) root.add(video);
  root.add([label, hit]);

  return {
    label, hit, height, glow,
    paint(active: boolean, focused: boolean) {
      const top = hit.y - height / 2;
      const left = hit.x - width / 2;
      graphics.clear();
      if (close) {
        const { x, y } = hit;
        graphics.fillStyle(0xb83c40).fillCircle(x, y, 20);
        graphics.lineStyle(2, focused ? 0xffd882 : 0x853032).strokeCircle(x, y, 19);
        graphics.lineStyle(3, 0xffffff)
          .lineBetween(x - 6, y - 6, x + 6, y + 6)
          .lineBetween(x + 6, y - 6, x - 6, y + 6);
      } else if (secondary) {
        graphics.lineStyle(2, focused ? 0x946026 : 0xc9aa90)
          .strokeRoundedRect(left + 1, top + 1, width - 2, height - 2, 11);
      } else if (art) {
        art.setPosition(hit.x, hit.y).setAlpha(active ? 1 : 0.5);
      } else {
        const fill = reward ? 0x257a4c : neutral ? 0xf3dfbc : frame === frames.negative ? 0x993e40 : 0x245b46;
        graphics.fillStyle(fill, active ? 1 : 0.55).fillRoundedRect(left, top, width, height, 12);
        graphics.lineStyle(2, neutral ? 0xd4b58b : 0x593e36)
          .strokeRoundedRect(left, top, width, height, 12);
      }
      glow?.clear().lineStyle(3, 0xffd882).strokeRoundedRect(left + 2, top + 2, width - 4, height - 4, 11);
      decoration?.setY(top + CORNER_SIZE / 2 - CORNER_OVERHANG).setAlpha(active ? 1 : 0.5);
      label.setY(hit.y - 2).setAlpha(active ? 1 : 0.8);
      if (video) {
        label.setX(hit.x + videoSpace / 2);
        video.setPosition(label.x - label.width / 2 - VIDEO_GAP - VIDEO_WIDTH / 2, label.y).setAlpha(label.alpha);
      }
      if (state) {
        const track = left + width - 84;
        graphics.fillStyle(action.checked ? 0x245b46 : 0x675450).fillRoundedRect(track, hit.y - 14, 68, 28, 14);
        graphics.fillStyle(0xfff4db).fillCircle(track + (action.checked ? 54 : 14), hit.y, 10);
        state.setPosition(track + (action.checked ? 23 : 45), hit.y).setText(t(action.checked ? "common.yes" : "common.no"));
        fitText(state.setFontSize(14), 36, 11);
      }
      if (active && focused && !close && !secondary) {
        graphics.lineStyle(2, neutral ? 0x946026 : 0xffd882)
          .strokeRoundedRect(left + 4, top + 4, width - 8, height - 8, 9);
      }
    },
  };
}
