import Phaser from "phaser";
import { addWorkshopBackground } from "./background";
import { HEIGHT, WIDTH } from "./geometry";
import { scenePorts } from "./ports";
import { keyboardButtons, label, sprite } from "./presentation";
import { DialogFlow, watchScene } from "./sceneFlow";
import { drawIcon, paintPill, WORKSHOP_INK, workshopButton, workshopLogo } from "./workshopControls";

export class MenuScene extends Phaser.Scene {
  constructor() { super("Menu"); }

  create(): void {
    const { meta, ui } = scenePorts();
    const snow = addWorkshopBackground(this);
    let leaving = false;
    const purse = this.add.graphics();
    paintPill(purse, 91, 92, 114, 40);
    if (this.textures.exists("workshop") && this.textures.get("workshop").has("coin")) {
      sprite(this, "coin", 57, 92).setDisplaySize(27, 27);
    } else {
      drawIcon(purse, "coin", 57, 92, 0xa66535);
    }
    const coinCount = label(this, 103, 92, String(meta.state().coins), 19, WORKSHOP_INK);
    const dialogs = new DialogFlow(() => {
      if (coinCount.scene) coinCount.setText(String(meta.state().coins));
    });

    workshopLogo(this, WIDTH / 2, 199, 292);
    label(this, WIDTH / 2, 270, "Майстерня Санти", 23, WORKSHOP_INK);
    const stage = this.add.graphics();
    stage.fillStyle(0x75452e, 0.17).fillEllipse(WIDTH / 2, 437, 336, 37);
    stage.fillStyle(0xffebc2, 0.86).fillEllipse(WIDTH / 2, 431, 336, 31);
    stage.fillStyle(0xfff6de).fillEllipse(WIDTH / 2, 426, 320, 20);
    const tree = sprite(this, "tree", 70, 428).setOrigin(0.5, 1);
    tree.setScale(128 / tree.height);
    const santa = sprite(this, "santa", 190, 426).setOrigin(0.5, 1);
    santa.setScale(115 / santa.height);
    const sleigh = sprite(this, "sleigh", 311, 430).setOrigin(0.5, 1);
    sleigh.setScale(120 / sleigh.width);
    this.tweens.add({ targets: santa, y: 419, duration: 1050, ease: "Sine.InOut", yoyo: true, repeat: -1 });
    label(this, WIDTH - 16, HEIGHT - 17, "build " + __BUILD__, 12, WORKSHOP_INK).setOrigin(1, 0.5);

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
      workshopButton(this, WIDTH / 2, 527, 248, 62, "Грати", {
        icon: "play", style: "red", fontSize: 26,
        run: whenReady(() => { leaving = true; this.scene.start("LevelMap"); }),
      }),
      workshopButton(this, WIDTH / 2, 603, 248, 54, "Крамниця", { icon: "coin", run: whenReady(shop) }),
      workshopButton(this, 339, 92, 46, 46, "", { icon: "gear", run: whenReady(settings) }),
    ];
    const stopKeyboard = keyboardButtons(this, controls, () => !leaving && !dialogs.busy);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      dialogs.close();
      stopKeyboard();
    });
    watchScene(this, suspended => { if (suspended) snow.pause(); else snow.resume(); });
  }
}
