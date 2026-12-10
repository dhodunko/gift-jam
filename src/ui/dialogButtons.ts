import type Phaser from "phaser";

const ATLAS = "dialog";
const MIN_HEIGHT = 48;
const CORNER_SIZE = 28;
const CORNER_OVERHANG = 8;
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

export function createDialogButton(
  scene: Phaser.Scene, root: Phaser.GameObjects.Container, width: number, index: number,
  action: { label: string; tone?: DialogButtonTone; primary?: boolean },
  layout: "row" | "close" | "standard" = "standard",
) {
  const atlas = scene.textures.exists(ATLAS) ? scene.textures.get(ATLAS) : undefined;
  const frame = dialogButtonFrame(action.tone, action.primary);
  const neutral = frame === frames.neutral;
  const corner = corners[index % corners.length];
  const hasCorner = layout === "standard" && atlas?.has(corner);
  const label = scene.add.text(0, 0, action.label, {
    fontFamily: "Arial, sans-serif", fontSize: layout === "row" ? 16 : layout === "close" ? 26 : 17, fontStyle: "bold",
    color: neutral ? "#422835" : "#FFF4DB",
    align: layout === "row" ? "left" : "center", resolution: scene.cameras.main.zoom, lineSpacing: 3,
    wordWrap: { width: layout === "close" ? width : width - (layout === "row" ? 128 : hasCorner ? 44 : 28), useAdvancedWrap: true },
  }).setOrigin(layout === "row" ? 0 : 0.5, 0.5);
  const height = Math.max(layout === "close" ? 44 : MIN_HEIGHT, Math.ceil(44 * scene.scale.displayScale.y / scene.cameras.main.zoomY), label.height + (layout === "close" ? 4 : 16));
  const hit = scene.add.zone(0, 0, width, height).setScrollFactor(0);
  const graphics = scene.add.graphics();
  const renderer = scene.game.renderer;
  // Phaser's NineSlice renders on WebGL. Canvas uses the drawn background.
  const art = atlas?.has(frame) && renderer && "gl" in renderer
    ? scene.add.nineslice(0, 0, ATLAS, frame, width * 2, height * 2, 32, 32, 32, 40).setScale(0.5)
    : undefined;
  const decoration = hasCorner
    ? scene.add.image((index % 2 === 0 ? -1 : 1) * (width / 2 - CORNER_SIZE / 2 + CORNER_OVERHANG), 0, ATLAS, corner)
      .setDisplaySize(CORNER_SIZE, CORNER_SIZE)
    : undefined;
  if (art) root.add(art);
  root.add(graphics);
  if (decoration) root.add(decoration);
  root.add([label, hit]);

  return {
    label, hit, height,
    paint(active: boolean, focused: boolean) {
      const top = hit.y - height / 2;
      const left = hit.x - width / 2;
      graphics.clear();
      if (art) {
        art.setPosition(hit.x, hit.y).setAlpha(active ? 1 : 0.5);
      } else {
        const fill = neutral ? 0xf3dfbc : frame === frames.negative ? 0x993e40 : 0x245b46;
        graphics.fillStyle(fill, active ? 1 : 0.55).fillRoundedRect(left, top, width, height, 12);
        graphics.lineStyle(2, neutral ? 0xd4b58b : 0x593e36)
          .strokeRoundedRect(left, top, width, height, 12);
      }
      decoration?.setY(top + CORNER_SIZE / 2 - CORNER_OVERHANG).setAlpha(active ? 1 : 0.5);
      label.setY(hit.y - 2).setAlpha(active ? 1 : 0.8);
      if (active && focused) {
        graphics.lineStyle(2, neutral ? 0x946026 : 0xffd882)
          .strokeRoundedRect(left + 4, top + 4, width - 8, height - 8, 9);
      }
    },
  };
}
