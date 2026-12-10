import type Phaser from "phaser";
import { HEIGHT, WIDTH } from "./geometry";
import type { Popup, PopupFunctions } from "./ports";
import { button, keyboardButtons, label } from "./presentation";

type Action = { caption: string; run?: () => void; keepOpen?: boolean };

function panel(s: Phaser.Scene, title: string, detail: string, actions: Action[]): Popup {
  const start = 447 - (actions.length - 1) * 29;
  const top = start - 154;
  const shell = s.add.graphics();
  shell.fillStyle(0x101922, 0.79).fillRect(0, 0, WIDTH, HEIGHT);
  shell.fillStyle(0x293a43).fillRoundedRect(23, top, WIDTH - 46, 190 + actions.length * 58, 22);
  shell.lineStyle(2, 0xe9c184, 0.9).strokeRoundedRect(23, top, WIDTH - 46, 190 + actions.length * 58, 22);
  const shield = s.add.zone(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT).setInteractive();
  const headline = label(s, WIDTH / 2, top + 41, title, 24);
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
  showWin: (s, coins, canDouble, next, double) => panel(s, "Усі подарунки доставлено!", `Нагорода · ${coins} монет`, [
    { caption: "Далі", run: next },
    ...(canDouble ? [{ caption: "Подвоїти нагороду", run: double }] : []),
  ]),
  showLose: (s, canReward, retry, reward, exit, stock) => panel(s, "Час вичерпано", "Ельфи ще чекають на подарунки", [
    { caption: "Спробувати ще", run: retry },
    ...(stock ? [{ caption: "+30 с із запасу", run: stock }] : canReward ? [{ caption: "+30 с за рекламу", run: reward }] : []),
    { caption: "До меню", run: exit },
  ]),
  showPause: (s, resume, restart, menu) => panel(s, "Пауза", "Майстерня зачекає", [
    { caption: "Продовжити", run: resume }, { caption: "Почати знову", run: restart }, { caption: "До меню", run: menu },
  ]),
  showSettings(s, music, sfx, change, back) {
    let popup: Popup;
    const draw = () => {
      popup?.close();
      popup = panel(s, "Налаштування", "Звук майстерні", [
        { caption: `Музика · ${music ? "увімк." : "вимк."}`, keepOpen: true, run: () => {
          music = !music;
          change(music, sfx);
          draw();
        } },
        { caption: `Ефекти · ${sfx ? "увімк." : "вимк."}`, keepOpen: true, run: () => {
          sfx = !sfx;
          change(music, sfx);
          draw();
        } },
        { caption: "Назад", run: back },
      ]);
    };
    draw();
    return { close: () => popup.close() };
  },
  showShop: (s, coins, items, owned, select, back) => panel(s, "Крамниця", `Баланс · ${coins} монет`, [
    ...items.map(item => ({
      caption: item.label + (owned.includes(item.id) ? "  ✓" : item.coins ? `  +${item.coins}` : ""),
      run: owned.includes(item.id) ? undefined : () => select(item.id),
    })),
    { caption: "Назад", run: back },
  ]),
  showPurchaseConfirm: (s, offer, accept, cancel) =>
    panel(s, "Підтвердити покупку?", `${offer}\nСимуляція — кошти не списуються`, [
      { caption: "Підтвердити", run: accept }, { caption: "Скасувати", run: cancel },
    ]),
  showTimePurchase: (s, coins, price, accept, cancel) =>
    panel(s, "Додати 30 секунд?", `Баланс · ${coins} монет`, [
      { caption: `Додати за ${price} монет`, run: accept }, { caption: "Скасувати", run: cancel },
    ]),
  showAdConfirm: (s, placement, accept, cancel) => panel(s, "Переглянути рекламу?", ({
    time: "Додаткові 30 секунд за повний перегляд",
    double: "Подвоєння нагороди за повний перегляд",
    interstitial: "Коротка перерва перед наступним рівнем",
  })[placement] ?? "", [
    { caption: "Переглянути", run: accept }, { caption: "Пропустити", run: cancel },
  ]),
  showFakeAd(s, done) {
    let seconds = 3;
    let popup: Popup;
    const draw = () => {
      popup?.close();
      popup = panel(s, "Рекламна пауза", `Залишилося: ${seconds} с`, [
        { caption: "Закрити раніше", run: () => finish(false) },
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
  showTutorial(s, hint) {
    const text = label(s, WIDTH / 2, 168, hint, 16).setWordWrapWidth(325);
    return { close: () => text.destroy() };
  },
  showComingSoon: (s, back) => panel(s, "Сезони Санти", "Вже зовсім скоро", [{ caption: "Назад", run: back }]),
  showFinal: (s, stars, menu) => panel(s, "Майстерня врятована!", `Зібрано зірок · ${stars} / 30`, [
    { caption: "До меню", run: menu },
  ]),
};
