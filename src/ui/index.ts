import { coinAmount, formatNumber, getLocale, LANGUAGES, plural, setLocale, t, type Locale } from "../i18n";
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

export function showWin(
  s: S, coins: number, canDouble: boolean, next: Act, double: Act, decorationPoints = 0, stars = 1, reduceMotion = false, previousCoins?: number,
): Popup {
  const rewardText = (amount: number) => amount ? `+${coinAmount(amount)}` : coinAmount(amount);
  const startingCoins = !reduceMotion && previousCoins !== undefined ? Math.min(previousCoins, coins) : coins;
  const popup = showModal(s, {
    title: t("win.title"),
    elf: "dialog_elf_happy",
    resultCue: true,
    body: decorationPoints > 0 ? `+${plural("amount.decoration", decorationPoints)}` : undefined,
    footer: t("win.elfQuip"),
    badge: { text: rewardText(startingCoins), icon: "coin" },
    content: { height: 58, draw: (root, top) => drawWinStars(root, top, stars, reduceMotion || previousCoins !== undefined) },
    actions: [
      { label: t("action.next"), run: next, primary: true },
      ...(canDouble ? [{ label: t("win.double"), run: double, video: true }] : []),
    ],
  });
  if (startingCoins < coins) {
    let displayed = startingCoins;
    const updateBadge = (amount: number) => {
      if (amount === displayed) return;
      displayed = amount;
      popup.setBadge(rewardText(amount));
    };
    const countUp = s.tweens.addCounter({
      from: startingCoins, to: coins, duration: 500, ease: "Cubic.Out",
      onUpdate: tween => updateBadge(Math.round(tween.getValue() ?? coins)),
      onComplete: () => updateBadge(coins),
    });
    popup.cleanup.push(() => countUp.remove());
  }
  return popup;
}

export function showLose(
  s: S, canReward: boolean, retry: Act, reward: Act, exit: Act, stock?: Act, reduceMotion = false,
): Popup {
  const showLoss = () => showModal(s, {
    title: t("loss.title"),
    elf: "dialog_elf_sad",
    resultCue: true,
    footer: t("loss.elfQuip"),
    close: () => confirmLoss(exit),
    reduceMotion: () => reduceMotion,
    actions: [
      ...(canReward ? [{ label: t("lose.addTime"), run: reward, primary: true, video: true, variant: "reward" as const }] : []),
      ...(stock ? [{ label: t("time.stock"), run: stock, primary: !canReward, tone: "neutral" as const }] : []),
      { label: t("action.retry"), run: () => confirmLoss(retry), variant: "secondary" },
    ],
  });

  const confirmLoss = (leave: Act) => {
    const openedAt = performance.now();
    const confirm = showModal(s, {
      title: t("lose.confirm"),
      content: {
        height: 40,
        draw(root, top) {
          const heart = s.add.graphics().setY(top + 2);
          heart.fillStyle(0xb83c40).fillCircle(-9, 11, 12).fillCircle(9, 11, 12)
            .fillTriangle(-20, 15, 20, 15, 0, 37);
          heart.lineStyle(4, 0xfff3db).beginPath().moveTo(4, 2)
            .lineTo(-3, 14).lineTo(4, 18).lineTo(-3, 28).strokePath();
          root.add(heart);
        },
      },
      actions: [
        { label: t("action.confirm"), tone: "negative", staysOpen: true, run: () => {
          // A second tap from the lose dialog must not accept the new prompt.
          if (performance.now() - openedAt >= 300) confirm.finish(leave);
        } },
        { label: t("action.back"), primary: true, variant: "secondary", run: () => { popup = showLoss(); } },
      ],
    });
    popup = confirm;
  };

  let popup = showLoss();
  return { close: () => popup.close() };
}

export function showPause(s: S, resume: Act, restart: Act, menu: Act): Popup {
  return showModal(s, {
    title: t("pause.title"),
    actions: [
      { label: t("action.resume"), run: resume, primary: true },
      { label: t("action.restart"), run: restart, tone: "negative" },
      { label: t("action.menu"), run: menu, tone: "negative" },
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
  const current = getLocale();
  let open = true;
  let selecting = false;
  const select = async (locale: Locale) => {
    if (selecting) return;
    selecting = true;
    const changed = await setLocale(locale);
    selecting = false;
    if (!open) return;
    if (!changed) {
      popup.setBody(t("settings.loadFailed"));
      return;
    }
    s.scene.restart({});
    popup.finish(back);
  };
  const popup = showModal(s, {
    title: t("settings.title"),
    reduceMotion: () => reduceMotion ?? false,
    body: t("settings.language"),
    footer: t("common.build", { build: __BUILD__ }),
    actions: [
      { label: t("settings.music"), checked: music, staysOpen: true, run: () => {
        music = !music;
        popup.setActionChecked(0, music);
        change(music, sfx, reduceMotion);
      } },
      { label: t("settings.sfx"), checked: sfx, staysOpen: true, run: () => {
        sfx = !sfx;
        popup.setActionChecked(1, sfx);
        change(music, sfx, reduceMotion);
      } },
      ...(reduceMotion === undefined ? [] : [{ label: t("settings.motion"), checked: reduceMotion, staysOpen: true, run: () => {
        reduceMotion = !reduceMotion;
        popup.setActionChecked(2, reduceMotion);
        change(music, sfx, reduceMotion);
      } }]),
      ...Object.entries(LANGUAGES).map(([code, label]) => ({
        label, choice: true, staysOpen: true, disabled: code === current,
        tone: code === current ? "positive" as const : "neutral" as const,
        run: () => { void select(code as Locale); },
      })),
      { label: t("action.back"), primary: true, staysOpen: true, run: () => {
        if (!selecting) popup.finish(back);
      } },
    ],
  });
  popup.cleanup.push(() => { open = false; });
  return popup;
}

export function showShop(s: S, coins: number, items: ShopItem[], owned: string[], select: (id: string) => void, back: Act): Popup {
  const available = items.find(item => !owned.includes(item.id));
  return showModal(s, {
    title: t("shop.legacyTitle"),
    badge: { text: coinAmount(coins), icon: "coin" },
    actions: [
      ...items.map(({ id, label, coins }) => {
        const bought = owned.includes(id);
        return {
          label: bought ? t("shop.ownedOffer", { label }) : coins > 0 ? `${label}\n${coinAmount(coins)}` : label,
          run: bought ? undefined : () => select(id),
          primary: id === available?.id,
          tone: bought ? "neutral" as const : "positive" as const,
        };
      }),
      { label: t("action.back"), run: back, primary: !available, tone: "negative" },
    ],
  });
}

const adCopy = new Map([
  ["time", "ad.time"],
  ["interstitial", "ad.interstitial"],
]);

export function showAdConfirm(s: S, placement: string, accept: Act, cancel: Act): Popup {
  return showModal(s, {
    title: t("ad.title"),
    body: t(adCopy.get(placement) ?? "ad.generic"),
    actions: [
      { label: t("action.watch"), run: accept, primary: true, tone: "neutral" },
      { label: t("action.skip"), run: cancel, tone: "negative" },
    ],
  });
}

export function showFakeAd(s: S, done: (completed: boolean) => void): Popup {
  const popup = showModal(s, {
    title: t("ad.mock"),
    badge: { text: t("amount.seconds", { count: 3 }) },
    actions: [{ label: t("ad.earlyClose"), run: () => done(false), primary: true, tone: "negative" }],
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
      else popup.setBadge(t("amount.seconds", { count: seconds }));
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

export function showPurchaseConfirm(s: S, label: string, accept: Act, cancel: Act, costCoins: number | null = null): Popup {
  const body = costCoins === null ? t("purchase.mock", { label })
    : t("purchase.debit", { label, price: plural("amount.coinsAcc", costCoins) });
  return showModal(s, {
    title: t("purchase.title"),
    body,
    actions: [
      { label: t("action.confirm"), run: accept, primary: true },
      { label: t("action.cancel"), run: cancel, tone: "negative" },
    ],
  });
}

export function showTimePurchase(s: S, coins: number, price: number, accept: Act, cancel: Act): Popup {
  return showModal(s, {
    title: t("time.purchase"),
    body: t("shop.balance", { coins: coinAmount(coins) }),
    actions: [
      { label: t("time.buy", { price: plural("amount.coinsAcc", price) }), run: accept, primary: true },
      { label: t("action.cancel"), run: cancel, tone: "negative" },
    ],
  });
}

export function showTutorial(s: S, hint: string, anchor?: () => { x: number; y: number }, swatch?: string): Popup {
  return showHint(s, hint, anchor, swatch);
}

export function showComingSoon(s: S, back: Act): Popup {
  return showModal(s, {
    title: t("seasons.title"),
    body: t("seasons.body"),
    actions: [{ label: t("action.back"), run: back, primary: true }],
  });
}

export function showFinal(s: S, stars: number, menu: Act): Popup {
  return showModal(s, {
    title: t("final.title"),
    body: t("final.body"),
    badge: { text: t("final.stars", { stars: formatNumber(stars) }), icon: "star" },
    actions: [{ label: t("action.menu"), run: menu, primary: true }],
  });
}
