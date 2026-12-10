import Phaser from "phaser";
import { t } from "../i18n";
import { fitText } from "../i18n/fitText";
import { audio } from "./audio/AudioBus";
import { COMIC_PANELS, nextComicPanel } from "./comic";
import { HEIGHT, WIDTH } from "./geometry";
import { showLoadingPanel } from "./loadingPanel";
import { scenePorts } from "./ports";
import { keyboardButtons, label, UI_FONT } from "./presentation";
import { watchScene } from "./sceneFlow";

const ATLAS = "comic";
const PANEL_MS = 4000;
const COLORS = ["#944c37", "#45684b", "#595274", "#a65442"];

function placeholder(scene: Phaser.Scene, panel: number): string {
  const key = `comic-placeholder-${panel}`;
  const texture = scene.textures.createCanvas(key, WIDTH, HEIGHT)!;
  const ctx = texture.getContext();
  ctx.fillStyle = COLORS[panel - 1];
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = "#fff3db";
  ctx.strokeStyle = "#38231c";
  ctx.lineWidth = 8;
  ctx.font = `bold 108px ${UI_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.strokeText(String(panel), WIDTH / 2, HEIGHT / 2);
  ctx.fillText(String(panel), WIDTH / 2, HEIGHT / 2);
  texture.refresh();
  return key;
}

export class ComicScene extends Phaser.Scene {
  constructor() { super("Comic"); }

  preload(): void {
    const files = Object.keys(import.meta.glob(["/public/assets/comic.png", "/public/assets/comic.json"]));
    if (files.length === 2 && !this.textures.exists(ATLAS)) {
      const asset = `${import.meta.env.BASE_URL}assets/comic`;
      this.load.atlas(ATLAS, `${asset}.png`, `${asset}.json`);
      if (!this.scene.isActive("Boot")) showLoadingPanel(this);
    }
  }

  create({ replay = false } = {}): void {
    const { meta } = scenePorts();
    const { music, sfx, reduceMotion } = meta.state().settings;
    audio.setSettings(music, sfx);
    audio.pauseMusic(true);

    const ownedTextures: string[] = [];
    const atlas = this.textures.exists(ATLAS) ? this.textures.get(ATLAS) : undefined;
    if (atlas) ownedTextures.push(ATLAS);
    const panels = Array.from({ length: COMIC_PANELS }, (_, index) => {
      const frame = `panel${index + 1}`;
      if (atlas?.has(frame)) return { key: ATLAS, frame };
      const key = placeholder(this, index + 1);
      ownedTextures.push(key);
      return { key };
    });
    let front = this.add.image(WIDTH / 2, HEIGHT / 2, panels[0].key, panels[0].frame);
    let back = this.add.image(WIDTH / 2, HEIGHT / 2, panels[0].key, panels[0].frame).setVisible(false);
    const chrome = this.add.graphics().setDepth(2);
    chrome.fillStyle(0x271916, 0.94).fillRoundedRect(14, 740, WIDTH - 28, 56, 16)
      .fillRoundedRect(WIDTH - 134, 12, 122, 44, 14);
    const caption = label(this, WIDTH / 2, 768, "", 21).setDepth(3);
    const skipText = fitText(label(this, WIDTH - 73, 34, t("comic.skip"), 16).setDepth(3), 106, 12);
    const dots = panels.map((_, index) => this.add.circle(WIDTH / 2 + (index - 1.5) * 19, 817, 4)
      .setStrokeStyle(1.5, 0x38231c).setDepth(3));

    const start = this.add.graphics().setDepth(2)
      .fillStyle(0x38231c).fillRoundedRect(83, 662, 224, 62, 18)
      .fillStyle(0x9c3539).fillRoundedRect(86, 664, 218, 54, 15)
      .lineStyle(2, 0xf6ca82).strokeRoundedRect(86, 664, 218, 54, 15);
    const startText = fitText(label(this, WIDTH / 2, 691, t("comic.start"), 27).setDepth(3), 190, 15);
    const startHit = this.add.zone(WIDTH / 2, 691, 224, 62).setInteractive({ useHandCursor: true });
    const skipBounds = new Phaser.Geom.Rectangle();
    const skipHit = this.add.zone(WIDTH - 12, 12, 122, 44).setOrigin(1, 0)
      .setInteractive(skipBounds, Phaser.Geom.Rectangle.Contains);
    skipHit.input!.cursor = "pointer";
    const resizeSkip = () => {
      const width = Math.max(122, Math.ceil(44 * this.scale.displayScale.x / this.cameras.main.zoomX));
      const height = Math.max(44, Math.ceil(44 * this.scale.displayScale.y / this.cameras.main.zoomY));
      skipHit.setSize(width, height);
      skipBounds.setTo(0, 0, width, height);
    };
    resizeSkip();

    let panel = 1;
    let finished = false;
    let fade: Phaser.Tweens.Tween | undefined;
    const timer = this.time.addEvent({ delay: PANEL_MS, loop: true, callback: () => advance() });
    const render = (animate: boolean) => {
      fade?.remove();
      back.setAlpha(1).setVisible(animate).setDepth(0);
      const { key, frame } = panels[panel - 1];
      front.setTexture(key, frame).setDepth(1).setVisible(true).setAlpha(animate ? 0 : 1);
      front.setScale(Math.max(WIDTH / front.width, HEIGHT / front.height));
      if (animate) {
        fade = this.tweens.add({ targets: front, alpha: 1, duration: 250,
          onComplete: () => { back.setVisible(false); fade = undefined; } });
      }
      caption.setWordWrapWidth(0).setFontSize(21).setText(t(`comic.${panel}`));
      fitText(caption, WIDTH - 56, 12);
      dots.forEach((dot, index) => dot.setFillStyle(index + 1 === panel ? 0xffda88 : 0xbaa397));
      const last = panel === COMIC_PANELS;
      start.setVisible(last);
      startText.setVisible(last);
      startHit.input!.enabled = last;
      timer.paused = last;
    };
    const advance = (skip = false) => {
      if (finished) return;
      const next = nextComicPanel(panel, skip);
      if (next === null) {
        finished = true;
        timer.paused = true;
        if (!replay) meta.markComicSeen();
        this.scene.start("Menu", {});
        return;
      }
      panel = next;
      const outgoing = front;
      front = back;
      back = outgoing;
      render(!reduceMotion);
    };
    const tap = (skip: boolean) => {
      if (finished) return;
      audio.play("ui_tap");
      timer.elapsed = 0;
      advance(skip);
    };
    const pointerUp = (pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (!pointer.wasCanceled && (pointer.wasTouch || pointer.button === 0)) tap(over.includes(skipHit));
    };
    skipHit.on("activate", () => tap(true));
    startHit.on("activate", () => tap(false));
    skipHit.on("keyboard-focus", (focused: boolean) => skipText.setColor(focused ? "#ffda88" : "#fff3db"));
    startHit.on("keyboard-focus", (focused: boolean) => startText.setColor(focused ? "#ffda88" : "#fff3db"));
    const releaseKeyboard = keyboardButtons(this, [skipHit, startHit], () => !finished);

    render(false);
    watchScene(this, () => {}, resizeSkip);
    this.input.on(Phaser.Input.Events.POINTER_UP, pointerUp);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off(Phaser.Input.Events.POINTER_UP, pointerUp);
      releaseKeyboard();
      timer.remove();
      fade?.remove();
      for (const key of ownedTextures) this.textures.remove(key);
    });
  }
}
