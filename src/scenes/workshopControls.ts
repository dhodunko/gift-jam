import { LEVEL_THEMES, type LevelBackground } from "./levelBackground";
import { fitText } from "../i18n/fitText";
import Phaser from "phaser";
import { audio } from "./audio/AudioBus";
import { WORKSHOP_ATLAS, label, sprite } from "./presentation";

export const WORKSHOP_INK = "#552b2c";
const CREAM = 0xffe5af;
const RED = 0xa4373c;
const BROWN = 0x985837;

type Icon = "play" | "pause" | "coin" | "gear" | "left" | "right" | "lock";

export interface PillColors {
  fill: number;
  border: number;
  highlight: number;
}

export function paintPill(
  face: Phaser.GameObjects.Graphics, x: number, y: number, width: number, height: number,
  style: "cream" | "red" | "locked" = "cream", focused = false, colors?: PillColors,
): void {
  const left = x - width / 2;
  const top = y - height / 2;
  const radius = height / 2;
  const red = style === "red";
  const locked = style === "locked";
  face.fillStyle(0x753c2b, 0.36).fillRoundedRect(left, top + 4, width, height, radius);
  face.fillStyle(colors?.fill ?? (red ? RED : locked ? 0xd9b58f : CREAM)).fillRoundedRect(left, top, width, height, radius);
  face.lineStyle(focused ? 3 : 1.6, focused ? 0xfffbeb : colors?.border ?? (red ? 0x7e292c : BROWN))
    .strokeRoundedRect(left, top, width, height, radius);
  face.lineStyle(1, colors?.highlight ?? (red ? 0xf99079 : 0xfff4d5), 0.75)
    .strokeRoundedRect(left + 3, top + 3, width - 6, height - 6, radius - 3);
}

export function drawIcon(g: Phaser.GameObjects.Graphics, icon: Icon, x: number, y: number, color: number): void {
  g.fillStyle(color).lineStyle(3, color);
  switch (icon) {
    case "play":
      g.fillTriangle(x - 6, y - 9, x - 6, y + 9, x + 9, y);
      break;
    case "pause":
      g.fillRect(x - 5, y - 7.5, 3, 15).fillRect(x + 2, y - 7.5, 3, 15);
      break;
    case "coin":
      g.fillStyle(0xffce6d).fillCircle(x, y, 10).lineStyle(1.5, 0xa66535).strokeCircle(x, y, 9);
      g.fillStyle(0xa66535).fillPoints([{ x, y: y - 5 }, { x: x + 5, y }, { x, y: y + 5 }, { x: x - 5, y }], true);
      break;
    case "gear":
      for (let index = 0; index < 8; index++) {
        const angle = index * Math.PI / 4;
        g.lineBetween(x + Math.cos(angle) * 7, y + Math.sin(angle) * 7,
          x + Math.cos(angle) * 11, y + Math.sin(angle) * 11);
      }
      g.lineStyle(4, color).strokeCircle(x, y, 6.5);
      break;
    case "left":
    case "right": {
      const direction = icon === "left" ? -1 : 1;
      g.lineBetween(x - direction * 4, y - 7, x + direction * 4, y);
      g.lineBetween(x + direction * 4, y, x - direction * 4, y + 7);
      break;
    }
    case "lock":
      g.lineStyle(1.7, color).strokeRoundedRect(x - 3.5, y - 6, 7, 8, 3);
      g.fillRoundedRect(x - 5.5, y - 2, 11, 8, 2);
      break;
  }
}

export function workshopButton(
  scene: Phaser.Scene, x: number, y: number, width: number, height: number, caption: string,
  options: {
    icon?: Icon; style?: "cream" | "red" | "locked"; run?: () => void; fontSize?: number;
    colors?: PillColors; ink?: string; stroke?: string; iconColor?: number;
  },
): Phaser.GameObjects.Text {
  const { icon, run, style = run ? "cream" : "locked", fontSize = 19 } = options;
  const face = scene.add.graphics();
  const textX = caption && icon ? x + 12 : x;
  const red = style === "red";
  const view = label(scene, textX, y, caption, fontSize, options.ink ?? (red ? "#fff4db" : WORKSHOP_INK));
  if (options.stroke) view.setStroke(options.stroke, 3);
  fitText(view, width - (icon && caption ? 42 : 20), 12);
  const paint = (focused: boolean) => {
    face.clear();
    paintPill(face, x, y, width, height, style, focused, options.colors);
    if (icon) {
      const iconX = caption ? textX - view.width / 2 - 17 : x;
      drawIcon(face, icon, iconX, y, options.iconColor ?? (red ? 0xfff4db : run ? 0x863832 : 0x936d58));
    }
  };

  paint(false);
  view.once(Phaser.GameObjects.Events.DESTROY, () => { if (face.scene) face.destroy(); });
  if (run) {
    let hit: Phaser.GameObjects.Text | Phaser.GameObjects.Zone = view;
    const hitX = x - textX + (view.width - width) / 2;
    const hitY = (view.height - height) / 2;
    if (icon === "pause") {
      const zone = scene.add.zone(x, y, 48, 48);
      const bounds = new Phaser.Geom.Rectangle();
      const resize = () => {
        const w = Math.max(48, Math.ceil(44 * scene.scale.displayScale.x / scene.cameras.main.zoomX));
        const h = Math.max(48, Math.ceil(44 * scene.scale.displayScale.y / scene.cameras.main.zoomY));
        zone.setSize(w, h).setOrigin(0.5);
        bounds.setTo(0, 0, w, h);
      };
      resize();
      zone.setInteractive(bounds, Phaser.Geom.Rectangle.Contains);
      scene.scale.on(Phaser.Scale.Events.RESIZE, resize);
      zone.once(Phaser.GameObjects.Events.DESTROY, () => scene.scale.off(Phaser.Scale.Events.RESIZE, resize));
      view.once(Phaser.GameObjects.Events.DESTROY, () => { if (zone.scene) zone.destroy(); });
      hit = zone;
    } else if (width === height) {
      view.setInteractive(new Phaser.Geom.Circle(hitX + width / 2, hitY + height / 2, width / 2), Phaser.Geom.Circle.Contains);
    } else {
      view.setInteractive(new Phaser.Geom.Rectangle(hitX, hitY, width, height), Phaser.Geom.Rectangle.Contains);
    }
    if (hit.input) hit.input.cursor = "pointer";
    let pressed: number | undefined;
    const activate = () => { audio.play("ui_tap"); run(); };
    hit.on("pointerover", () => paint(true));
    hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => { if (pointer.primaryDown) pressed = pointer.id; });
    hit.on("pointerout", () => { pressed = undefined; paint(false); });
    hit.on("pointerup", (pointer: Phaser.Input.Pointer) => {
      if (pressed !== pointer.id) return;
      pressed = undefined;
      if (!pointer.wasCanceled) activate();
    });
    view.on("activate", activate);
    view.on("keyboard-focus", paint);
  }
  return view;
}

export function workshopLogo(scene: Phaser.Scene, x: number, y: number, width: number): Phaser.GameObjects.Container {
  const logo = scene.add.container(x, y);
  if (scene.textures.exists(WORKSHOP_ATLAS) && scene.textures.get(WORKSHOP_ATLAS).has("logo")) {
    const image = sprite(scene, "logo", 0, 0);
    logo.add(image.setScale(width / image.width));
  } else {
    const face = scene.add.graphics();
    paintPill(face, 0, 0, width - 14, width * 0.31);
    logo.add([face, label(scene, 0, 0, "Gift Jam", 52, "#96343a")]);
  }
  return logo;
}

export function gameTrimTexture(scene: Phaser.Scene, part: "header" | "wallet" | "timer" | "urgent", variant: LevelBackground = "warm"): string {
  const density = Math.ceil(scene.cameras.main.zoom);
  const key = `workshop-game-trim-${variant}-${part}-${density}`;
  if (scene.textures.exists(key)) return key;
  const theme = LEVEL_THEMES[variant];
  const graphics = new Phaser.GameObjects.Graphics(scene).scaleCanvas(density, density);
  const width = part === "header" ? 294 : part === "wallet" ? 112 : 92;
  const height = part === "header" ? 54 : 44;
  if (part === "timer" || part === "urgent") {
    graphics.fillStyle(part === "urgent" ? 0x8f2835 : theme.timerChip).fillRoundedRect(2, 2, width, height, 13);
    if (part === "timer") {
      graphics.lineStyle(2, Phaser.Display.Color.HexStringToColor(theme.ink).color).strokeCircle(14, 21, 8)
        .lineBetween(14, 16, 14, 21).lineBetween(14, 21, 18, 23);
    }
  } else {
    paintPill(graphics, width / 2 + 2, height / 2 + 2, width, height, "cream", false, theme.hud);
  }
  graphics.generateTexture(key, (width + 4) * density, (height + 8) * density);
  graphics.destroy();
  return key;
}

export function prepareGameTrim(scene: Phaser.Scene, variant: LevelBackground): void {
  for (const part of ["header", "wallet", "timer", "urgent"] as const) gameTrimTexture(scene, part, variant);
}
