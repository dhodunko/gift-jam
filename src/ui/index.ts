import Phaser from "phaser";
import { showHint, showModal, type Popup } from "./modal";
import { drawWinStars } from "./winStars";

export type { Popup } from "./modal";

type S = Phaser.Scene;
type Act = () => void;

export interface ShopItem {
  id: string;
  label: string;
  coins: number;
}

// Display balances and awards using Ukrainian digit grouping.
const numbers = new Intl.NumberFormat("uk-UA");
const plurals = new Intl.PluralRules("uk-UA");

function coinAmount(coins: number, one = "монета"): string {
  const plural = plurals.select(coins);
  const unit = plural === "one" ? one : plural === "few" ? "монети" : "монет";
  return `${numbers.format(coins)} ${unit}`;
}

export function showWin(
  s: S, coins: number, canDouble: boolean, next: Act, double: Act, decorationPoints = 0, stars = 1, reduceMotion = false,
): Popup {
  return showModal(s, {
    title: "Рівень пройдено!",
    elf: "dialog_elf_happy",
    resultCue: true,
    body: decorationPoints > 0
      ? `Усі подарунки доставлено.\n+${numbers.format(decorationPoints)} ${decorationPoints === 1 ? "очко" : "очки"} прикрашання`
      : "Усі подарунки доставлено.",
    badge: { text: coins ? `+${coinAmount(coins)}` : coinAmount(coins), icon: "coin" },
    content: { height: 58, draw: (root, top) => drawWinStars(root, top, stars, reduceMotion) },
    actions: [
      { label: "Далі", run: next, primary: true },
      ...(canDouble ? [{ label: "Подвоїти нагороду", run: double, video: true }] : []),
    ],
  });
}

export function showLose(s: S, canReward: boolean, retry: Act, reward: Act, exit: Act, stock?: Act): Popup {
  return showModal(s, {
    title: "Час вичерпано",
    elf: "dialog_elf_sad",
    resultCue: true,
    body: "Нова спроба або вихід коштуватимуть 1 життя.",
    actions: [
      ...(stock ? [{ label: "+30 с із запасу", run: stock, primary: true }] : []),
      ...(canReward ? [{ label: "+30 с за рекламу", run: reward, primary: true, tone: "neutral" as const }] : []),
      { label: "Спробувати ще", run: retry, tone: "positive" },
      { label: "До меню", run: exit, tone: "negative" },
    ],
  });
}

export function showPause(s: S, resume: Act, restart: Act, menu: Act): Popup {
  return showModal(s, {
    title: "Пауза",
    actions: [
      { label: "Продовжити", run: resume, primary: true },
      { label: "Почати спочатку", run: restart, tone: "negative" },
      { label: "До меню", run: menu, tone: "negative" },
    ],
  });
}

export function showSettings(
  s: S,
  music: boolean,
  sfx: boolean,
  change: (music: boolean, sfx: boolean, reduceMotion?: boolean) => void,
  back: Act,
  reduceMotion?: boolean,
): Popup {
  const popup = showModal(s, {
    title: "Налаштування",
    footer: `Збірка ${__BUILD__}`,
    actions: [
      { label: "Музика", checked: music, staysOpen: true, run: () => {
        music = !music;
        popup.setActionChecked(0, music);
        change(music, sfx, reduceMotion);
      } },
      { label: "Звуки", checked: sfx, staysOpen: true, run: () => {
        sfx = !sfx;
        popup.setActionChecked(1, sfx);
        change(music, sfx, reduceMotion);
      } },
      ...(reduceMotion === undefined ? [] : [{ label: "Менше анімацій", checked: reduceMotion, staysOpen: true, run: () => {
        reduceMotion = !reduceMotion;
        popup.setActionChecked(2, reduceMotion);
        change(music, sfx, reduceMotion);
      } }]),
      { label: "Назад", run: back, primary: true },
    ],
  });
  return popup;
}

export function showShop(s: S, coins: number, items: ShopItem[], owned: string[], select: (id: string) => void, back: Act): Popup {
  const available = items.find(item => !owned.includes(item.id));
  return showModal(s, {
    title: "Крамниця",
    badge: { text: coinAmount(coins), icon: "coin" },
    actions: [
      ...items.map(({ id, label, coins }) => {
        const bought = owned.includes(id);
        return {
          label: bought ? `${label} · Придбано` : coins > 0 ? `${label}\n${coinAmount(coins)}` : label,
          run: bought ? undefined : () => select(id),
          primary: id === available?.id,
          tone: bought ? "neutral" as const : "positive" as const,
        };
      }),
      { label: "Назад", run: back, primary: !available, tone: "negative" },
    ],
  });
}

const adCopy = new Map([
  ["time", "Перегляньте рекламу до кінця, щоб отримати ще 30 секунд на цей рівень."],
  ["double", "Перегляньте рекламу до кінця, щоб подвоїти нагороду за рівень."],
  ["interstitial", "Коротка рекламна пауза перед наступним рівнем. Можна пропустити й одразу грати далі."],
]);

export function showAdConfirm(s: S, placement: string, accept: Act, cancel: Act): Popup {
  return showModal(s, {
    title: "Переглянути рекламу?",
    body: adCopy.get(placement) ?? "Показати коротку імітацію реклами?",
    actions: [
      { label: "Переглянути", run: accept, primary: true, tone: "neutral" },
      { label: "Пропустити", run: cancel, tone: "negative" },
    ],
  });
}

export function showFakeAd(s: S, done: (completed: boolean) => void): Popup {
  const popup = showModal(s, {
    title: "Імітація реклами",
    badge: { text: "3 с" },
    actions: [{ label: "Закрити раніше", run: () => done(false), primary: true, tone: "negative" }],
  });

  let seconds = 3;
  let blurred = !document.hasFocus();
  const timer = s.time.addEvent({
    delay: 1000,
    repeat: 2,
    paused: document.hidden || blurred,
    callback: () => {
      seconds--;
      if (seconds === 0) popup.finish(() => done(true));
      else popup.setBadge(`${seconds} с`);
    },
  });
  const syncVisibility = () => { timer.paused = document.hidden || blurred; };
  const blur = () => {
    blurred = true;
    syncVisibility();
  };
  const focus = () => {
    blurred = false;
    syncVisibility();
  };
  document.addEventListener("visibilitychange", syncVisibility);
  s.game.events.on(Phaser.Core.Events.BLUR, blur).on(Phaser.Core.Events.FOCUS, focus);
  popup.cleanup.push(() => {
    document.removeEventListener("visibilitychange", syncVisibility);
    s.game.events.off(Phaser.Core.Events.BLUR, blur).off(Phaser.Core.Events.FOCUS, focus);
    // Leave removal to the clock so closing from a timer callback cannot skip another event.
    timer.paused = false;
    timer.remove(false);
    timer.destroy();
  });
  return popup;
}

export function showPurchaseConfirm(s: S, label: string, accept: Act, cancel: Act): Popup {
  const coinOffer = label.match(/^(.+?) (?:за|·) (\d+(?:[ \u00a0\u202f]\d{3})*) монет(?:а|и|у)?$/u);
  let body = `${label}\n\nСимуляція — кошти не списуються`;
  if (coinOffer) {
    const [, item, amount] = coinOffer;
    const price = coinAmount(Number(amount.replace(/\s/gu, "")), "монету");
    body = `${item}\n\nСписати ${price}?`;
  }
  return showModal(s, {
    title: "Підтвердити покупку?",
    body,
    actions: [
      { label: "Підтвердити", run: accept, primary: true },
      { label: "Скасувати", run: cancel, tone: "negative" },
    ],
  });
}

export function showTimePurchase(s: S, coins: number, price: number, accept: Act, cancel: Act): Popup {
  return showModal(s, {
    title: "Додати 30 секунд?",
    body: `Баланс · ${coinAmount(coins)}`,
    actions: [
      { label: `Додати за ${coinAmount(price, "монету")}`, run: accept, primary: true },
      { label: "Скасувати", run: cancel, tone: "negative" },
    ],
  });
}

export function showTutorial(s: S, hint: string, anchor?: () => { x: number; y: number }): Popup {
  return showHint(s, hint, anchor);
}

export function showComingSoon(s: S, back: Act): Popup {
  return showModal(s, {
    title: "Сезони Санти",
    body: "Вже зовсім скоро",
    actions: [{ label: "Назад", run: back, primary: true }],
  });
}

export function showFinal(s: S, stars: number, menu: Act): Popup {
  return showModal(s, {
    title: "Майстерня святкує!",
    body: "Усі 30 рівнів пройдено. Подарунки вже в санях Санти!",
    badge: { text: `${numbers.format(stars)} / 30 зірок`, icon: "star" },
    actions: [{ label: "До меню", run: menu, primary: true }],
  });
}
