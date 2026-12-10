import Phaser from "phaser";
import { LAST_LEVEL, WIDTH } from "./geometry";
import { scenePorts } from "./ports";
import { backdrop, button, keyboardButtons, label } from "./presentation";
import { DialogFlow, watchScene } from "./sceneFlow";

const PAGE_SIZE = 10;
const PAGE_COUNT = LAST_LEVEL / PAGE_SIZE;

export class LevelMapScene extends Phaser.Scene {
  constructor() { super("LevelMap"); }

  create(data: { levelId?: number } = {}): void {
    const { meta, ui } = scenePorts();
    const dialogs = new DialogFlow();
    let leaving = false;
    const save = meta.state();
    let page = Math.floor(((data.levelId ?? save.unlockedLevel) - 1) / PAGE_SIZE);
    let pageObjects: Phaser.GameObjects.Text[] = [];
    let stopKeyboard: (() => void) | undefined;
    backdrop(this);
    label(this, WIDTH / 2, 67, "Мапа майстерні", 32);
    const stars = save.stars.reduce((sum, value) => sum + value, 0);
    label(this, WIDTH / 2, 112, `★ ${stars} / ${LAST_LEVEL}     ·     ${save.coins} монет`, 17, "#f0ce99");

    const whenReady = (action: () => void) => () => { if (!leaving && !dialogs.busy) action(); };
    const leave = (key: "Menu" | "Game", levelId?: number) => {
      leaving = true;
      this.scene.start(key, { levelId });
    };
    const back = button(this, WIDTH / 2, 768, 232, "До меню", whenReady(() => leave("Menu")));
    const seasons = button(this, WIDTH / 2, 675, 232, "Сезони Санти", whenReady(() => {
      dialogs.show(once => ui.showComingSoon(this, once(() => {})));
    }));
    const drawPage = () => {
      stopKeyboard?.();
      for (const object of pageObjects) object.destroy();
      pageObjects = [];
      const focusable: Phaser.GameObjects.Text[] = [];
      for (let index = 0; index < PAGE_SIZE; index++) {
        const id = page * PAGE_SIZE + index + 1;
        const locked = id > save.unlockedLevel;
        const caption = locked ? `${id}  ·  закрито` : `${id}  ${save.stars[id] ? "★" : "☆"}`;
        const node = button(this, 117 + index % 2 * 156, 190 + Math.floor(index / 2) * 76, 136,
          caption, locked ? undefined : whenReady(() => leave("Game", id)), 58);
        pageObjects.push(node);
        if (!locked) focusable.push(node);
      }
      const prev = button(this, 72, 584, 76, "←", page > 0 ? whenReady(() => { page--; drawPage(); }) : undefined);
      const next = button(this, 318, 584, 76, "→", page + 1 < PAGE_COUNT
        ? whenReady(() => { page++; drawPage(); }) : undefined);
      pageObjects.push(prev, next, label(this, WIDTH / 2, 584, `Сторінка ${page + 1} / ${PAGE_COUNT}`, 16));
      focusable.push(...[prev, next].filter(control => control.input?.enabled), seasons, back);
      stopKeyboard = keyboardButtons(this, focusable, () => !leaving && !dialogs.busy);
    };
    drawPage();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      dialogs.close();
      stopKeyboard?.();
    });
    watchScene(this, () => {});
  }
}
