import { preloadDialogAtlas } from "../ui/dialogButtons";
import { coinAmount, t } from "../i18n";
import { fitText } from "../i18n/fitText";
import Phaser from "phaser";
import { audio } from "./audio/AudioBus";
import { addWorkshopBackground } from "./background";
import { LAST_LEVEL, WIDTH } from "./geometry";
import { scenePorts } from "./ports";
import { keyboardButtons, label, sprite } from "./presentation";
import { DialogFlow, watchScene } from "./sceneFlow";
import { drawIcon, paintPill, WORKSHOP_INK, workshopButton } from "./workshopControls";

const PAGE_SIZE = 10;
const PAGE_COUNT = Math.ceil(LAST_LEVEL / PAGE_SIZE);
const WAYPOINTS = [
  { x: 81, y: 235 }, { x: 195, y: 213 }, { x: 307, y: 238 },
  { x: 302, y: 345 }, { x: 195, y: 362 }, { x: 81, y: 341 },
  { x: 83, y: 465 }, { x: 195, y: 478 }, { x: 306, y: 463 },
  { x: 195, y: 582 },
];

function drawTrail(scene: Phaser.Scene, count: number): Phaser.GameObjects.Graphics {
  const route = scene.add.graphics();
  if (count < 2) return route;
  const knots = WAYPOINTS.slice(0, count).map(({ x, y }) => new Phaser.Math.Vector2(x, y));
  const points = new Phaser.Curves.Spline(knots).getPoints(88);
  route.lineStyle(12, 0xc28d62, 0.53).strokePoints(points);
  route.lineStyle(7, 0xfff4d8).strokePoints(points);
  route.fillStyle(0xca9977);
  for (let index = 1; index < points.length; index += 2) {
    route.fillCircle(points[index].x, points[index].y, 1.7);
  }
  return route;
}

function drawStar(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
  const points = Array.from({ length: 10 }, (_, index) => {
    const angle = Math.PI * (index / 5 - 0.5);
    const radius = index % 2 ? 3 : 6.5;
    return { x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius };
  });
  g.fillStyle(0xffcb51).fillPoints(points, true);
  g.lineStyle(1.2, 0x955223).strokePoints(points, true);
}

export class LevelMapScene extends Phaser.Scene {
  constructor() { super("LevelMap"); }

  preload(): void { preloadDialogAtlas(this); }

  create(data: { levelId?: number } = {}): void {
    const { meta, ui } = scenePorts();
    const dialogs = new DialogFlow();
    let leaving = false;
    const save = meta.state();
    audio.setSettings(save.settings.music, save.settings.sfx);
    audio.setMusic("menu_loop");
    let page = Phaser.Math.Clamp(Math.floor(((data.levelId ?? save.unlockedLevel) - 1) / PAGE_SIZE), 0, PAGE_COUNT - 1);
    const pageObjects: Phaser.GameObjects.GameObject[] = [];
    let stopKeyboard: (() => void) | undefined;
    let pulse: Phaser.Tweens.Tween | undefined;

    const snow = addWorkshopBackground(this);
    const paper = this.add.graphics();
    paper.fillStyle(0x77432f, 0.4).fillRoundedRect(23, 177, 344, 465, 24);
    paper.fillStyle(0xf5d5a4).fillRoundedRect(23, 172, 344, 465, 24);
    paper.lineStyle(2, 0xb97f57).strokeRoundedRect(23, 172, 344, 465, 24);
    paper.lineStyle(1, 0xffedc4).strokeRoundedRect(28, 177, 334, 455, 20);
    paintPill(paper, WIDTH / 2, 103, 276, 48);

    fitText(label(this, WIDTH / 2, 103, t("map.title"), 27, WORKSHOP_INK), WIDTH - 48, 18);
    const stars = save.stars.reduce((sum, value) => sum + value, 0);
    const summary = label(this, WIDTH / 2 + 9, 149, `${stars} / ${LAST_LEVEL}     ·     ${coinAmount(save.coins)}`, 17, WORKSHOP_INK);
    drawStar(this.add.graphics(), summary.x - summary.width / 2 - 10, summary.y);

    const whenReady = (action: () => void) => () => { if (!leaving && !dialogs.busy) action(); };
    const leave = (key: "Menu" | "Game", levelId?: number) => {
      leaving = true;
      this.scene.start(key, { levelId });
    };
    const back = workshopButton(this, WIDTH / 2, 779, 192, 44, t("action.menu"), {
      run: whenReady(() => leave("Menu")),
    });
    const seasons = workshopButton(this, WIDTH / 2, 725, 192, 44, t("seasons.title"), {
      run: whenReady(() => dialogs.show(once => ui.showComingSoon(this, once(() => {})))),
    });

    const drawPage = () => {
      stopKeyboard?.();
      pulse?.remove();
      pulse = undefined;
      for (const object of pageObjects) object.destroy();
      pageObjects.length = 0;
      const focusable: Phaser.GameObjects.Text[] = [];
      const count = Math.min(PAGE_SIZE, LAST_LEVEL - page * PAGE_SIZE);
      pageObjects.push(drawTrail(this, count));

      for (let index = 0; index < count; index++) {
        const { x, y } = WAYPOINTS[index];
        const id = page * PAGE_SIZE + index + 1;
        const locked = id > save.unlockedLevel;
        const current = id === save.unlockedLevel;
        if (current) {
          const glow = this.add.graphics().setPosition(x, y);
          glow.fillStyle(0xfff5ce, 0.48).fillCircle(0, 0, 37);
          glow.lineStyle(3, 0xe4a139).strokeCircle(0, 0, 32);
          pageObjects.push(glow);
          pulse = this.tweens.add({
            targets: glow, scale: 1.14, alpha: 0.55, ease: "Sine.InOut", duration: 850,
            yoyo: true, repeat: -1,
          });
        }

        const node = workshopButton(this, x, y, 54, 54, String(id), {
          fontSize: 22, style: current ? "red" : locked ? "locked" : "cream",
          run: locked ? undefined : whenReady(() => leave("Game", id)),
        });
        pageObjects.push(node);
        if (locked) {
          const badge = this.add.graphics();
          badge.fillStyle(0xae8162).fillCircle(x + 19, y + 19, 9);
          drawIcon(badge, "lock", x + 19, y + 19, 0xfff3d5);
          pageObjects.push(badge);
        } else {
          focusable.push(node);
        }

        const earned = save.stars[id];
        if (earned > 0) {
          const rating = this.add.graphics();
          drawStar(rating, x, y + 34);
          pageObjects.push(rating);
        }
        if (current) {
          const santa = sprite(this, "santa", x + (x > WIDTH / 2 ? -45 : 45), y + 28);
          santa.setScale(40 / santa.height);
          pageObjects.push(santa);
        }
      }

      const prev = workshopButton(this, 95, 666, 48, 48, "", {
        icon: "left", run: page > 0 ? whenReady(() => { page--; drawPage(); }) : undefined,
      });
      const next = workshopButton(this, 295, 666, 48, 48, "", {
        icon: "right", run: page + 1 < PAGE_COUNT ? whenReady(() => { page++; drawPage(); }) : undefined,
      });
      pageObjects.push(prev, next, label(this, WIDTH / 2, 666, t("map.page", { page: page + 1, total: PAGE_COUNT }), 16, WORKSHOP_INK));
      focusable.push(...[prev, next].filter(control => control.input?.enabled), seasons, back);
      stopKeyboard = keyboardButtons(this, focusable, () => !leaving && !dialogs.busy);
    };

    drawPage();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      dialogs.close();
      stopKeyboard?.();
    });
    watchScene(this, suspended => { if (suspended) snow.pause(); else snow.resume(); });
  }
}
