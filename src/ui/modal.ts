import Phaser from "phaser";
import { audio } from "../scenes/audio/AudioBus";
import { HEIGHT, WIDTH } from "../scenes/geometry";
import { cameraScrollAtRest } from "../scenes/renderCamera";

const INK = "#512d26";
const PAPER = 0xfff3db;
const GOLD = 0xe9ad50;
const PINE = 0x245b46;
const FONT = "Arial, sans-serif";
const POPUP_DEPTH = 1000;
const BUTTON_MIN_HEIGHT = 48;
const BUTTON_GAP = 9;
const INSET = 20;
const modalRevision = new WeakMap<Phaser.Scene, number>();

export interface Popup {
  close(): void;
}

interface Action {
  label: string;
  run?: () => void;
  primary?: boolean;
  staysOpen?: boolean;
  disabled?: boolean;
}

interface ModalOptions {
  title: string;
  body?: string;
  footer?: string;
  badge?: { text: string; icon?: "coin" | "star" };
  content?: { height: number; draw(root: Phaser.GameObjects.Container, top: number): void };
  resultCue?: boolean;
  actions: Action[];
}

function popupText(scene: Phaser.Scene, value: string, width: number, size: number, bold = false) {
  return scene.add.text(0, 0, value, {
    fontFamily: FONT,
    fontSize: size,
    fontStyle: bold ? "bold" : "normal",
    color: INK,
    align: "center",
    resolution: scene.cameras.main.zoom,
    lineSpacing: 3,
    wordWrap: { width, useAdvancedWrap: true },
  }).setOrigin(0.5, 0);
}

export function showModal(scene: Phaser.Scene, options: ModalOptions) {
  const revision = (modalRevision.get(scene) ?? 0) + 1;
  modalRevision.set(scene, revision);
  const panelWidth = Math.min(WIDTH - 32, 342);
  const innerWidth = panelWidth - 2 * INSET;
  const minButtonHeight = Math.max(BUTTON_MIN_HEIGHT, Math.ceil(44 * scene.scale.displayScale.y / scene.cameras.main.zoomY));
  const offset = cameraScrollAtRest(scene);
  const root = scene.add.container(WIDTH / 2 - offset.x, HEIGHT / 2 - offset.y).setDepth(POPUP_DEPTH).setScrollFactor(0);
  const scrim = scene.add.rectangle(0, 0, WIDTH, HEIGHT, 0x221614, 0.73).setScrollFactor(0).setInteractive();
  const panel = scene.add.graphics();
  root.add([scrim, panel]);

  // Phaser selects drag targets before dispatching pointerdown.
  const previousTopOnly = scene.input.topOnly;
  scene.input.setTopOnly(true);
  const stop = (_pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) => {
    event.stopPropagation();
  };
  const stopWheel = (_pointer: Phaser.Input.Pointer, _dx: number, _dy: number, _dz: number, event: Phaser.Types.Input.EventData) => {
    event.stopPropagation();
  };
  for (const event of ["pointerdown", "pointerup", "pointermove"]) scrim.on(event, stop);
  scrim.on("wheel", stopWheel);

  let closed = false;
  const cleanup: (() => void)[] = [];
  const close = () => {
    if (closed) return;
    closed = true;
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, close);
    scene.events.off(Phaser.Scenes.Events.DESTROY, close);
    scene.input.setTopOnly(previousTopOnly);
    for (const release of cleanup) release();
    root.destroy();
  };

  const finish = (callback: () => void) => {
    if (closed) return;
    close();
    callback();
    if (modalRevision.get(scene) === revision) audio.play("modal_close");
  };

  const title = popupText(scene, options.title, innerWidth, 28, true);
  const body = options.body ? popupText(scene, options.body, innerWidth, 17) : undefined;
  root.add(title);
  if (body) root.add(body);

  let badge: Phaser.GameObjects.Text | undefined;
  let badgeBackground: Phaser.GameObjects.Graphics | undefined;
  let badgeIcon: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics | undefined;
  if (options.badge) {
    const { text, icon } = options.badge;
    badge = popupText(scene, text, innerWidth - 48, 24, true).setOrigin(0.5);
    badgeBackground = scene.add.graphics();
    root.add([badgeBackground, badge]);
    if (icon) {
      if (scene.textures.exists("workshop") && scene.textures.get("workshop").has(icon)) {
        badgeIcon = scene.add.image(0, 0, "workshop", icon).setDisplaySize(23, 23);
      } else {
        const emblem = scene.add.graphics();
        if (icon === "coin") {
          emblem.fillStyle(0xbb781d).fillCircle(0, 0, 11);
          emblem.fillStyle(GOLD).fillCircle(0, 0, 8);
          emblem.lineStyle(2, 0x885016).strokeCircle(0, 0, 4);
        } else {
          const points = Array.from({ length: 10 }, (_, i) => {
            const angle = (i * Math.PI) / 5 - Math.PI / 2;
            const radius = i % 2 === 0 ? 12 : 5.5;
            return new Phaser.Math.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius);
          });
          emblem.fillStyle(0xb87118).fillPoints(points, true);
        }
        badgeIcon = emblem;
      }
      root.add(badgeIcon);
    }
  }

  const buttons = options.actions.map((action, i) => {
    const graphics = scene.add.graphics();
    const label = popupText(scene, action.label, innerWidth - 28, 17, true).setOrigin(0.5);
    const buttonHeight = Math.max(minButtonHeight, label.height + 16);
    const hit = scene.add.zone(0, 0, innerWidth, buttonHeight).setScrollFactor(0);
    root.add([graphics, label, hit]);

    let pressedBy: number | undefined;
    if (action.run && !action.disabled) {
      hit.setInteractive({ useHandCursor: true });
      hit.on("pointerdown", (pointer: Phaser.Input.Pointer, x: number, y: number, event: Phaser.Types.Input.EventData) => {
        stop(pointer, x, y, event);
        if (!pointer.wasTouch && pointer.button !== 0) return;
        pressedBy = pointer.id;
        focus(i);
      });
      hit.on("pointerup", (pointer: Phaser.Input.Pointer, x: number, y: number, event: Phaser.Types.Input.EventData) => {
        stop(pointer, x, y, event);
        if (pressedBy !== pointer.id) return;
        pressedBy = undefined;
        if (!pointer.wasCanceled && (pointer.wasTouch || pointer.button === 0)) activate(i);
      });
      hit.on("pointerout", (pointer: Phaser.Input.Pointer) => {
        if (pressedBy === pointer.id) pressedBy = undefined;
      });
      hit.on("pointermove", stop);
      hit.on("wheel", stopWheel);
    }
    return { action, label, hit, graphics, height: buttonHeight };
  });

  function paintButton(index: number) {
    const { action, label, hit, graphics, height: h } = buttons[index];
    const active = action.run && !action.disabled;
    const primary = active && action.primary;
    const fill = primary ? PINE : active ? 0xf3dfbc : 0xe7d8bf;
    graphics.clear().fillStyle(fill).fillRoundedRect(-innerWidth / 2, hit.y - h / 2, innerWidth, h, 12);
    graphics.lineStyle(2, primary ? 0x164333 : 0xd4b58b)
      .strokeRoundedRect(-innerWidth / 2, hit.y - h / 2, innerWidth, h, 12);
    label.setColor(primary ? "#fff8e8" : active ? INK : "#665443");
    if (active && index === focused) {
      graphics.lineStyle(2, primary ? 0xffd882 : 0x946026)
        .strokeRoundedRect(-innerWidth / 2 + 4, hit.y - h / 2 + 4, innerWidth - 8, h - 8, 9);
    }
  }

  const enabledActions = () => buttons.flatMap(({ action }, index) => action.run && !action.disabled ? [index] : []);
  const enabled = enabledActions();
  let focused = enabled.find((index) => buttons[index].action.primary) ?? enabled[0];

  function focus(index: number) {
    const previous = focused;
    focused = index;
    if (previous !== undefined) paintButton(previous);
    if (index !== undefined) paintButton(index);
  }

  function activate(index: number) {
    if (closed) return;
    const { action } = buttons[index];
    if (!action.run || action.disabled) return;
    audio.play("ui_tap");
    if (action.staysOpen) action.run();
    else finish(action.run);
  }

  const keydown = (event: KeyboardEvent) => {
    if (!scene.input.enabled) return;
    if (event.key === "Tab") {
      event.preventDefault();
      const enabled = enabledActions();
      const shift = event.shiftKey ? -1 : 1;
      if (enabled.length) focus(enabled[(enabled.indexOf(focused) + shift + enabled.length) % enabled.length]);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!event.repeat && focused !== undefined) activate(focused);
    }
  };
  const keyboard = scene.input.keyboard;
  keyboard?.on("keydown", keydown);
  cleanup.push(() => keyboard?.off("keydown", keydown));
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, close);
  scene.events.once(Phaser.Scenes.Events.DESTROY, close);

  let panelHeight = 32 + title.height + 16 + 24;
  const footer = options.footer ? popupText(scene, options.footer, innerWidth, 12).setColor("#745c4e") : undefined;
  if (footer) panelHeight += footer.height + 14;
  if (body) panelHeight += body.height + 16;
  if (badge) panelHeight += 56 + 16;
  if (options.content) panelHeight += options.content.height + 16;
  panelHeight += buttons.reduce((total, button) => total + button.height, 0) + (buttons.length - 1) * BUTTON_GAP;

  const left = -panelWidth / 2;
  const top = -panelHeight / 2;
  panel.fillStyle(0x21120c, 0.28).fillRoundedRect(left, top + 8, panelWidth, panelHeight, 22);
  panel.fillStyle(PAPER).fillRoundedRect(left, top, panelWidth, panelHeight, 22);
  panel.lineStyle(3, 0xc18045).strokeRoundedRect(left, top, panelWidth, panelHeight, 22);
  panel.lineStyle(1, 0xe1b57e).strokeRoundedRect(left + 6, top + 6, panelWidth - 12, panelHeight - 12, 17);
  panel.fillStyle(GOLD).fillRoundedRect(-22, top + 17, 44, 4, 2);

  let y = top + 32;
  title.setY(y);
  y += title.height + 16;
  if (body) {
    body.setY(y);
    y += body.height + 16;
  }
  if (badge && badgeBackground) {
    const pillWidth = Math.max(106, badge.width + (badgeIcon ? 56 : 32));
    badgeBackground.fillStyle(0xf5dfa9).fillRoundedRect(-pillWidth / 2, y, pillWidth, 56, 15);
    badge.setPosition(badgeIcon ? 15 : 0, y + 28);
    badgeIcon?.setPosition(-badge.width / 2 - 9, y + 28);
    y += 56 + 16;
  }
  if (options.content) {
    options.content.draw(root, y);
    y += options.content.height + 16;
  }
  buttons.forEach((button, index) => {
    const center = y + button.height / 2;
    button.hit.setY(center);
    button.label.setY(center);
    paintButton(index);
    y += button.height + BUTTON_GAP;
  });
  if (footer) root.add(footer.setY(y + 4));
  if (!options.resultCue) audio.play("modal_open");

  return {
    close, finish, cleanup,
    setActionLabel(index: number, label: string) { buttons[index].label.setText(label); },
    disableAction(index: number) {
      const button = buttons[index];
      button.action.disabled = true;
      button.hit.disableInteractive();
      if (focused === index) focus(enabledActions()[0]);
      else paintButton(index);
    },
    setBadge(value: string) { badge?.setText(value); },
  };
}

export function showHint(scene: Phaser.Scene, hint: string): Popup {
  const hintWidth = Math.min(WIDTH - 32, 342);
  const offset = cameraScrollAtRest(scene);
  const root = scene.add.container(WIDTH / 2 - offset.x, 148 - offset.y).setDepth(POPUP_DEPTH - 1).setScrollFactor(0);
  const label = popupText(scene, hint, hintWidth - 28, 16, true);
  const panelHeight = label.height + 24;
  const panel = scene.add.graphics()
    .fillStyle(PAPER).fillRoundedRect(-hintWidth / 2, 0, hintWidth, panelHeight, 13)
    .lineStyle(2, 0xc18045).strokeRoundedRect(-hintWidth / 2, 0, hintWidth, panelHeight, 13);
  root.add([panel, label.setY(12)]);

  const close = () => {
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, close);
    scene.events.off(Phaser.Scenes.Events.DESTROY, close);
    if (root.scene) root.destroy();
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, close);
  scene.events.once(Phaser.Scenes.Events.DESTROY, close);
  return { close };
}
