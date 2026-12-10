import Phaser from "phaser";
import { HEIGHT, WIDTH } from "./geometry";
import { scenePorts } from "./ports";
import { backdrop, button, keyboardButtons, label, sprite } from "./presentation";
import { DialogFlow, watchScene } from "./sceneFlow";

export class MenuScene extends Phaser.Scene {
  constructor() { super("Menu"); }

  create(): void {
    const { meta, ui } = scenePorts();
    const dialogs = new DialogFlow();
    let leaving = false;
    backdrop(this);
    label(this, WIDTH - 20, HEIGHT - 22, `build ${__BUILD__}`, 12, "#d5bc9e").setOrigin(1);
    const hasLogo = this.textures.exists("workshop") && this.textures.get("workshop").has("logo");
    if (hasLogo) {
      const logo = sprite(this, "logo", WIDTH / 2, 214);
      logo.setScale(Math.min(260 / logo.width, 102 / logo.height));
    } else {
      label(this, WIDTH / 2, 214, "Gift Jam", 64).setStroke("#6c3c2c", 6);
    }
    label(this, WIDTH / 2, 277, "Майстерня Санти", 23, "#f0ce99");
    sprite(this, "tree", 124, 389).setDisplaySize(102, 102);
    sprite(this, "santa", 202, 378).setDisplaySize(118, 118);
    sprite(this, "sleigh", 272, 427).setDisplaySize(105, 85);

    const settings = () => {
      const { music, sfx } = meta.state().settings;
      dialogs.show((once, live) => ui.showSettings(this, music, sfx,
        live((nextMusic, nextSfx) => meta.setSettings(nextMusic, nextSfx)), once(() => {})));
    };
    const shop = () => {
      const { coins, starterPackBought, noAds } = meta.state();
      const owned: string[] = [];
      if (starterPackBought) owned.push("starter");
      if (noAds) owned.push("noAds");
      const items = meta.catalog();
      dialogs.show(once => ui.showShop(this, coins, items, owned, once(id => {
        const item = items.find(entry => entry.id === id);
        if (!item || owned.includes(id)) { shop(); return; }
        const purchase = (confirmed: boolean) => dialogs.wait<boolean>(
          done => meta.purchase(id, confirmed, done), shop);
        dialogs.show(confirm => ui.showPurchaseConfirm(this, item.label,
          confirm(() => purchase(true)), confirm(() => purchase(false))));
      }), once(() => {})));
    };
    const whenReady = (action: () => void) => () => { if (!leaving && !dialogs.busy) action(); };
    const controls = [
      button(this, WIDTH / 2, 530, 262, "Грати", whenReady(() => { leaving = true; this.scene.start("LevelMap"); }), 58),
      button(this, WIDTH / 2, 601, 262, "Налаштування", whenReady(settings)),
      button(this, WIDTH / 2, 661, 262, "Крамниця", whenReady(shop)),
    ];
    const stopKeyboard = keyboardButtons(this, controls, () => !leaving && !dialogs.busy);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      dialogs.close();
      stopKeyboard();
    });
    watchScene(this, () => {});
  }
}
