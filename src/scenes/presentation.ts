import { SYSTEM_FONT } from "../i18n";
import { fitText } from "../i18n/fitText";
import Phaser from "phaser";
import { COLOR_SYMBOL } from "../shared/types";
import { HEIGHT, WIDTH } from "./geometry";

const DEFAULT_THEME = {
  background: "#192c38", board: "#4a3028", ink: "#38231c", button: "#813a40",
  giftColors: ["#ca4949", "#397bba", "#307e65", "#bb781e", "#8154a4"],
};

type Palette = typeof DEFAULT_THEME;
type FrameRef = { key: string; frame?: string };
const ATLAS = "workshop";
export const UI_FONT = SYSTEM_FONT;

export function palette(scene: Phaser.Scene): Palette {
  return scene.cache.json.get("workshop-theme") ?? DEFAULT_THEME;
}

export function color(hex: string): number {
  return Phaser.Display.Color.HexStringToColor(hex).color;
}

export function label(scene: Phaser.Scene, x: number, y: number, text: string, size: number,
                      ink = "#fff3db", align: "left" | "center" = "center"): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, {
    fontFamily: UI_FONT, fontSize: size, fontStyle: "bold",
    color: ink, align, resolution: Math.max(2, scene.cameras.main.zoom),
  }).setOrigin(align === "left" ? 0 : 0.5, 0.5);
}

export function button(
  scene: Phaser.Scene, x: number, y: number, width: number, caption: string, run?: () => void, height = 48,
): Phaser.GameObjects.Text {
  const enabled = run !== undefined;
  const face = scene.add.graphics();
  const theme = palette(scene);
  const paint = (focused: boolean) => {
    face.clear();
    face.fillStyle(0x101a21, 0.72).fillRoundedRect(x - width / 2, y - height / 2 + 4, width, height, 12);
    face.fillStyle(enabled ? color(theme.button) : 0x344450)
      .fillRoundedRect(x - width / 2, y - height / 2, width, height, 12);
    face.lineStyle(focused ? 3 : 1, focused ? 0xffffff : 0xf9db9e, enabled ? 0.9 : 0.2)
      .strokeRoundedRect(x - width / 2, y - height / 2, width, height, 12);
  };
  paint(false);
  const text = label(scene, x, y, caption, 17, enabled ? "#fff3db" : "#d1d7dc");
  fitText(text, width - 20, 12);
  text.once(Phaser.GameObjects.Events.DESTROY, () => { if (face.scene) face.destroy(); });
  if (run) {
    text.setInteractive(new Phaser.Geom.Rectangle((text.width - width) / 2, (text.height - height) / 2, width, height),
      Phaser.Geom.Rectangle.Contains);
    if (text.input) text.input.cursor = "pointer";
    let pressed: number | undefined;
    text.on("pointerover", () => paint(true));
    text.on("pointerdown", (pointer: Phaser.Input.Pointer) => { if (pointer.primaryDown) pressed = pointer.id; });
    text.on("pointerout", () => { pressed = undefined; paint(false); });
    text.on("pointerup", (pointer: Phaser.Input.Pointer) => {
      if (pressed !== pointer.id) return;
      pressed = undefined;
      if (!pointer.wasCanceled) run();
    });
    text.on("activate", run);
    text.on("keyboard-focus", paint);
  }
  return text;
}

export function keyboardButtons(scene: Phaser.Scene, buttons: Phaser.GameObjects.GameObject[], enabled: () => boolean): () => void {
  let focused = -1;
  const keydown = (event: KeyboardEvent) => {
    if (!scene.input.enabled || !enabled() || !buttons.length) return;
    if (event.key === "Tab") {
      event.preventDefault();
      buttons[focused]?.emit("keyboard-focus", false);
      const offset = event.shiftKey ? -1 : 1;
      let next = focused === -1 && event.shiftKey ? buttons.length - 1
        : (focused + offset + buttons.length) % buttons.length;
      for (let count = 0; count < buttons.length; count++) {
        if (buttons[next].input?.enabled) {
          focused = next;
          buttons[focused].emit("keyboard-focus", true);
          return;
        }
        next = (next + offset + buttons.length) % buttons.length;
      }
      focused = -1;
    }
    if (buttons[focused]?.input?.enabled && !event.repeat && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      buttons[focused].emit("activate");
    }
  };
  scene.input.keyboard?.on("keydown", keydown);
  return () => scene.input.keyboard?.off("keydown", keydown);
}

export function backdrop(scene: Phaser.Scene): void {
  scene.cameras.main.setBackgroundColor(palette(scene).background);
  const ground = scene.add.graphics();
  ground.fillGradientStyle(0x152534, 0x152534, 0x294c51, 0x294c51);
  // Canvas ignores gradients on Graphics, so set a solid base as well.
  if (scene.game.renderer.type !== Phaser.WEBGL) ground.fillStyle(0x213940);
  ground.fillRect(6, 8, WIDTH - 12, HEIGHT - 16);
  ground.lineStyle(1, 0xf2c78d, 0.45);
  ground.strokeRoundedRect(14, 16, WIDTH - 28, HEIGHT - 32, 24);
  ground.lineStyle(1, 0xf2c78d, 0.24);
  ground.lineBetween(36, 141, WIDTH - 36, 141);
  ground.lineBetween(36, 714, WIDTH - 36, 714);
  ground.fillStyle(0xffe2ae, 0.23);
  for (let index = 0; index < 42; index++) {
    ground.fillCircle(24 + (index * 83) % 344, 32 + (index * 157) % 780, 1 + index % 3 * 0.45);
  }
}

function mark(graphics: Phaser.GameObjects.Graphics, symbol: string): void {
  graphics.fillStyle(0xfff5da).lineStyle(3, 0xfff5da);
  switch (symbol) {
    case "star": {
      const points = Array.from({ length: 10 }, (_, index) => {
        const angle = Math.PI * (index / 5 - 0.5);
        const radius = index % 2 ? 6 : 13;
        return { x: 32 + Math.cos(angle) * radius, y: 32 + Math.sin(angle) * radius };
      });
      graphics.fillPoints(points, true);
      break;
    }
    case "snowflake":
      for (let index = 0; index < 6; index++) {
        const angle = index * Math.PI / 3;
        const x = 32 + 12 * Math.cos(angle);
        const y = 32 + 12 * Math.sin(angle);
        graphics.lineBetween(32, 32, x, y);
        graphics.fillCircle(x, y, 2.6);
      }
      break;
    case "bell":
      graphics.fillCircle(32, 28, 8).fillRoundedRect(24, 27, 16, 12, 3);
      graphics.fillRect(21, 35, 22, 3).fillCircle(32, 41, 2.7);
      break;
    case "tree":
      graphics.fillTriangle(32, 19, 21, 38, 43, 38).fillRect(29, 37, 6, 7);
      break;
    case "heart":
      graphics.fillCircle(27, 29, 6.5).fillCircle(37, 29, 6.5);
      graphics.fillTriangle(21, 31, 43, 31, 32, 43);
      break;
  }
}

function character(g: Phaser.GameObjects.Graphics, frame: string): void {
  if (frame === "sleigh" || frame.startsWith("sleigh-")) {
    g.fillStyle(0xab3739).fillRoundedRect(9, 30, 49, 16, 7);
    g.fillRoundedRect(39, 22, 19, 20, 5);
    g.lineStyle(3, 0xeec36f).lineBetween(10, 51, 55, 51);
    g.lineBetween(22, 44, 22, 51).lineBetween(45, 44, 45, 51);
    return;
  }
  if (frame.startsWith("sack-")) {
    g.fillStyle(frame === "sack-0" ? 0xd74d59 : 0x3188bb)
      .fillEllipse(32, 38, 47, 40).fillTriangle(17, 8, 47, 8, 32, 34);
    g.lineStyle(3, 0xeec36f).lineBetween(23, 22, 41, 22);
    g.fillStyle(0xfff5dc).fillCircle(32, 39, 5);
    return;
  }
  if (frame === "tree") {
    g.fillStyle(0x276d58).fillTriangle(32, 6, 8, 50, 56, 50);
    g.fillStyle(0xc89a69).fillRect(27, 50, 10, 9);
    g.fillStyle(0xffd780).fillCircle(32, 9, 4).fillCircle(24, 38, 3).fillCircle(41, 43, 3);
    return;
  }
  const elf = frame.startsWith("elf-");
  const snowman = frame === "snowman";
  const reindeer = frame === "reindeer";
  g.fillStyle(elf ? 0x247761 : snowman ? 0xefeee4 : reindeer ? 0xa67348 : 0xb53a3d)
    .fillRoundedRect(15, 33, 34, 27, 12);
  g.fillStyle(snowman ? 0xfffbed : reindeer ? 0xbc8b5f : 0xf5cda2).fillCircle(32, 28, 14);
  g.fillStyle(0x30231f).fillCircle(27, 28, 1.8).fillCircle(37, 28, 1.8);
  if (reindeer) {
    g.lineStyle(3, 0xdeb487).lineBetween(23, 20, 16, 7).lineBetween(41, 20, 48, 7);
    g.lineBetween(17, 12, 12, 13).lineBetween(47, 12, 52, 13);
    g.fillStyle(0xc93e3d).fillCircle(32, 35, 4);
  } else if (snowman) {
    g.fillStyle(0x294255).fillRect(17, 16, 30, 4).fillRect(23, 7, 18, 10);
    g.fillStyle(0xe39a4a).fillTriangle(31, 31, 32, 36, 42, 33);
  } else {
    g.fillStyle(elf ? 0x38a582 : 0xcd494b).fillTriangle(15, 21, 48, 21, 34, 4);
    g.fillStyle(0xfff1d2).fillRoundedRect(16, 19, 32, 5, 3).fillCircle(34, 6, 4);
    if (!elf) g.fillEllipse(32, 38, 29, 13);
    else if (frame !== "elf-idle") {
      const arm = frame === "elf-cheer" ? 30 : 44;
      g.fillStyle(0xf5cda2).fillCircle(13, arm, 5).fillCircle(51, arm, 5);
    }
  }
}

export function frameFor(scene: Phaser.Scene, name: string): FrameRef {
  if (scene.textures.exists(ATLAS) && scene.textures.get(ATLAS).has(name)) return { key: ATLAS, frame: name };
  const key = `workshop-fallback-${name}`;
  if (scene.textures.exists(key)) return { key };
  const g = new Phaser.GameObjects.Graphics(scene);
  const density = Math.ceil(scene.cameras.main.zoom);
  g.scaleCanvas(density, density);
  let width = 64;
  let height = 64;
  const parts = name.split("-");
  if (parts[0] === "gift" || parts[0] === "belt") {
    const isBelt = parts[0] === "belt";
    width *= isBelt ? Number(parts[2]) : 1;
    height = isBelt ? 34 : 64;
    const giftColor = Number(parts[1]);
    g.fillStyle(0x291e29, 0.8).fillRoundedRect(2, 3, width - 4, height - 4, 9);
    g.fillStyle(color(palette(scene).giftColors[giftColor])).fillRoundedRect(3, 2, width - 6, height - 7, 8);
    g.fillStyle(0xffffff, 0.18).fillRoundedRect(7, 5, width - 14, height - 15, 6);
    if (isBelt) {
      g.lineStyle(2, 0xffebba, 0.68);
      g.lineBetween(9, height - 9, width - 9, height - 9);
      g.translateCanvas(width / 2 - 32, -17);
    } else {
      g.fillStyle(0xffe4b0, 0.45).fillRect(7, 26, 50, 9).fillRect(27, 3, 10, 53);
      g.fillStyle(0x2d2533, 0.55).fillCircle(32, 32, 17);
    }
    mark(g, COLOR_SYMBOL[giftColor]);
  } else if (name === "tile" || name === "hole") {
    g.fillStyle(name === "tile" ? color(palette(scene).board) : 0x101d25).fillRoundedRect(1, 1, 62, 62, 5);
    g.lineStyle(2, name === "tile" ? 0xe6b583 : 0x7f695c, 0.45).strokeRoundedRect(2, 2, 60, 60, 5);
    if (name === "tile") g.lineStyle(1, 0xd3a981, 0.16).lineBetween(7, 14, 57, 14).lineBetween(13, 49, 52, 49);
  } else if (name === "spark" || name === "star" || name === "snow") {
    mark(g, name === "snow" ? "snowflake" : "star");
  } else {
    character(g, name);
  }
  g.generateTexture(key, width * density, height * density);
  g.destroy();
  return { key };
}

export function sprite(scene: Phaser.Scene, name: string, x: number, y: number): Phaser.GameObjects.Image {
  const { key, frame } = frameFor(scene, name);
  return scene.add.image(x, y, key, frame);
}
