import { coinAmount, plural, t } from "../i18n";
import { fitText } from "../i18n/fitText";
import type Phaser from "phaser";
import { HEIGHT, WIDTH } from "./geometry";
import type { Popup, PopupFunctions } from "./ports";
import { button, color, keyboardButtons, label } from "./presentation";

type Action = { caption: string; run?: () => void; keepOpen?: boolean };

function panel(s: Phaser.Scene, title: string, detail: string, actions: Action[]): Popup {
  const start = 447 - (actions.length - 1) * 29;
  const top = start - 154;
  const shell = s.add.graphics();
  shell.fillStyle(0x101922, 0.79).fillRect(0, 0, WIDTH, HEIGHT);
  shell.fillStyle(0x293a43).fillRoundedRect(23, top, WIDTH - 46, 190 + actions.length * 58, 22);
  shell.lineStyle(2, 0xe9c184, 0.9).strokeRoundedRect(23, top, WIDTH - 46, 190 + actions.length * 58, 22);
  const shield = s.add.zone(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT).setInteractive();
  const headline = fitText(label(s, WIDTH / 2, top + 41, title, 24), 294, 16);
  const description = label(s, WIDTH / 2, top + 87, detail, 16).setWordWrapWidth(294);
  let closed = false;
  const buttons = actions.map(({ caption, run, keepOpen }, index) =>
    button(s, WIDTH / 2, start + index * 58, 282, caption, run && (() => {
      if (closed) return;
      if (!keepOpen) close();
      run();
    })));
  const stopKeyboard = keyboardButtons(s, buttons.filter(b => b.input?.enabled), () => !closed);
  const close = () => {
    if (closed) return;
    closed = true;
    stopKeyboard();
    shell.destroy();
    shield.destroy();
    headline.destroy();
    description.destroy();
    for (const control of buttons) control.destroy();
  };
  return { close };
}

export const fixturePopups: PopupFunctions = {
  showWin: (s, coins, canDouble, next, double) => panel(s, t("fixture.win"), t("fixture.reward", { coins: coinAmount(coins) }), [
    { caption: t("action.next"), run: next },
    ...(canDouble ? [{ caption: t("win.double"), run: double }] : []),
  ]),
  showLose: (s, canReward, retry, reward, exit, stock) => panel(s, t("loss.title"), t("fixture.loss"), [
    { caption: t("action.retry"), run: retry },
    ...(stock ? [{ caption: t("time.stock"), run: stock }] : canReward ? [{ caption: t("time.ad"), run: reward }] : []),
    { caption: t("action.menu"), run: exit },
  ]),
  showPause: (s, resume, restart, menu) => panel(s, t("pause.title"), t("fixture.pause"), [
    { caption: t("action.resume"), run: resume }, { caption: t("fixture.restart"), run: restart }, { caption: t("action.menu"), run: menu },
  ]),
  showSettings(s, music, sfx, change, back) {
    let popup: Popup;
    const draw = () => {
      popup?.close();
      popup = panel(s, t("settings.title"), t("fixture.sound"), [
        { caption: `${t("settings.music")} · ${t(music ? "common.yes" : "common.no")}`, keepOpen: true, run: () => {
          music = !music;
          change(music, sfx);
          draw();
        } },
        { caption: `${t("fixture.effects")} · ${t(sfx ? "common.yes" : "common.no")}`, keepOpen: true, run: () => {
          sfx = !sfx;
          change(music, sfx);
          draw();
        } },
        { caption: t("action.back"), run: back },
      ]);
    };
    draw();
    return { close: () => popup.close() };
  },
  showShop: (s, coins, items, owned, select, back) => panel(s, t("shop.legacyTitle"), t("shop.balance", { coins: coinAmount(coins) }), [
    ...items.map(item => ({
      caption: item.label + (owned.includes(item.id) ? "  ✓" : item.coins ? `  +${item.coins}` : ""),
      run: owned.includes(item.id) ? undefined : () => select(item.id),
    })),
    { caption: t("action.back"), run: back },
  ]),
  showPurchaseConfirm: (s, label, accept, cancel, costCoins = null) =>
    panel(s, t("purchase.title"), costCoins === null ? t("purchase.mock", { label })
      : t("purchase.debit", { label, price: plural("amount.coinsAcc", costCoins) }), [
      { caption: t("action.confirm"), run: accept }, { caption: t("action.cancel"), run: cancel },
    ]),
  showTimePurchase: (s, coins, price, accept, cancel) =>
    panel(s, t("time.purchase"), t("shop.balance", { coins: coinAmount(coins) }), [
      { caption: t("time.buy", { price: coinAmount(price) }), run: accept }, { caption: t("action.cancel"), run: cancel },
    ]),
  showAdConfirm: (s, placement, accept, cancel) => panel(s, t("ad.title"), ({
    time: t("fixture.adTime"),
    double: t("fixture.adDouble"),
    interstitial: t("fixture.adBreak"),
  })[placement] ?? "", [
    { caption: t("action.watch"), run: accept }, { caption: t("action.skip"), run: cancel },
  ]),
  showFakeAd(s, done) {
    let seconds = 3;
    let popup: Popup;
    const draw = () => {
      popup?.close();
      popup = panel(s, t("fixture.adPause"), t("fixture.adRemaining", { seconds: t("amount.seconds", { count: seconds }) }), [
        { caption: t("ad.earlyClose"), run: () => finish(false) },
      ]);
    };
    const timer = s.time.addEvent({ delay: 1000, repeat: 2, callback: () => {
      seconds--;
      if (seconds > 0) draw();
      else finish(true);
    } });
    const close = () => {
      timer.remove(false);
      popup.close();
    };
    const finish = (completed: boolean) => {
      close();
      done(completed);
    };
    draw();
    return { close };
  },
  showTutorial(s, hint, _anchor, swatch) {
    const text = label(s, WIDTH / 2 + (swatch ? 10 : 0), 168, hint, 16).setWordWrapWidth(swatch ? 305 : 325);
    const dot = swatch ? s.add.circle((WIDTH - text.width) / 2, 168, 6, color(swatch)) : undefined;
    return { close: () => { text.destroy(); dot?.destroy(); } };
  },
  showComingSoon: (s, back) => panel(s, t("seasons.title"), t("seasons.body"), [{ caption: t("action.back"), run: back }]),
  showFinal: (s, stars, menu) => panel(s, t("fixture.final"), t("fixture.finalStars", { stars }), [
    { caption: t("action.menu"), run: menu },
  ]),
};
