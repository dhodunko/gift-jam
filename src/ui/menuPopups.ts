import type Phaser from "phaser";
import type { MenuShopItem, Profile, WheelPrize } from "../meta";
import { showModal, type Popup } from "./modal";
import { audio } from "../scenes/audio/AudioBus";
import { SFX_DURATION } from "../scenes/audio/ids";

export const MENU_ATLAS = "menu";
const AVATARS = ["avatar_santa", "avatar_elf", "avatar_reindeer"];

export function avatarFrame(index: number): string {
  return AVATARS[index] ?? AVATARS[0];
}

type Close = () => void;

export function showProfile(scene: Phaser.Scene, profile: Profile, close: Close): Popup {
  return showModal(scene, {
    title: "Профіль",
    content: {
      height: 162,
      draw(root, top) {
        const avatar = (frame: string) => scene.add.image(0, top + 35, MENU_ATLAS, frame).setScale(0.72);
        const line = (y: number, text: string, size: number) => scene.add.text(0, top + y, text, {
          fontFamily: "Arial, sans-serif", fontStyle: "bold", fontSize: size, color: "#512d26",
          wordWrap: { width: 290, useAdvancedWrap: true }, align: "center", resolution: scene.cameras.main.zoom,
        }).setOrigin(0.5);
        root.add([
          avatar("avatar_frame"), avatar(avatarFrame(profile.avatarIndex)),
          line(92, profile.name, 22),
          line(127, `Рівні · ${profile.levelsCleared}/${profile.totalLevels}`, 17),
          line(151, `Зірки · ${profile.stars}`, 17),
        ]);
      },
    },
    actions: [{ label: "Закрити", run: close, primary: true }],
  });
}

export function showMenuShop(
  scene: Phaser.Scene, coins: number, lives: number, maxLives: number, stock: number,
  items: MenuShopItem[], message: string, select: (item: MenuShopItem) => void, close: Close,
): Popup {
  const numbers = new Intl.NumberFormat("uk-UA");
  const coinPacks = items.filter(item => item.coins > 0 && item.id !== "starter");
  const boosts = items.filter(item => item.id === "starter" || item.costCoins !== null);
  const standalone = items.filter(item => !coinPacks.includes(item) && !boosts.includes(item));
  const row = (item: MenuShopItem, group?: string) => {
    const full = item.id === "lives" && lives >= maxLives;
    const detail = item.purchased ? "Придбано" : full ? "Життя повні" : item.costCoins !== null ?
      `${numbers.format(item.costCoins)} монет` : item.coins ? `+${numbers.format(item.coins)} монет` : "Демо";
    const note = item.purchased || full ? undefined : item.costCoins === null && item.coins > 0 ? "Демо" :
      item.costCoins !== null && item.costCoins > coins ? "Бракує монет" : undefined;
    return { group, tone: "positive" as const, label: item.label, detail, note, run: item.purchased || full ? undefined : () => select(item) };
  };
  return showModal(scene, {
    title: "Магазин",
    body: `${numbers.format(coins)} монет  ·  Життя ${lives}/${maxLives}\nЗапас +30 с · ${stock}${message ? `\n\n${message}` : ""}`,
    close,
    actions: [
      ...coinPacks.map((item, i) => row(item, i === 0 ? "Монети" : undefined)),
      ...boosts.map((item, i) => row(item, i === 0 ? "Підсилення" : undefined)),
      ...standalone.map(item => row(item)),
    ],
  });
}

interface WheelOptions {
  prizes: WheelPrize[];
  spinsLeft: number;
  reduceMotion: boolean;
  spin: () => { index: number; livesAdded: number } | null;
  finish: () => void;
  close: Close;
}

export function showWheel(scene: Phaser.Scene, options: WheelOptions): Popup {
  let disc: Phaser.GameObjects.Container;
  let result: Phaser.GameObjects.Text;
  let tween: Phaser.Tweens.Tween | undefined;
  const popup = showModal(scene, {
    title: "Колесо фортуни",
    body: options.spinsLeft > 0 ? "Сьогодні доступне 1 обертання" : "Сьогодні обертань більше немає",
    content: {
      height: 318,
      draw(root, top) {
        const y = top + 152;
        disc = scene.add.container(0, y);
        disc.add(scene.add.image(0, 0, MENU_ATLAS, "wheel_disc").setScale(0.5));
        options.prizes.forEach((prize, index) => {
          const angle = index * Math.PI * 2 / options.prizes.length - Math.PI / 2;
          const x = Math.cos(angle) * 94;
          const labelY = Math.sin(angle) * 94;
          const quantity = scene.add.text(x, labelY, String(prize.coins || prize.lives), {
            fontFamily: "Arial, sans-serif", fontSize: 16, fontStyle: "bold",
            color: "#fff8dd", resolution: scene.cameras.main.zoom,
          }).setOrigin(0.5);
          const backing = scene.add.graphics().fillStyle(0x432722)
            .fillRoundedRect(x - quantity.width / 2 - 5, labelY - 10, quantity.width + 10, 20, 6);
          disc.add([backing, quantity]);
        });
        result = scene.add.text(0, top + 298, options.spinsLeft > 0 ? "Призи · монети та життя" : "", {
          fontFamily: "Arial, sans-serif", fontSize: 17, fontStyle: "bold", color: "#512d26", resolution: scene.cameras.main.zoom,
        }).setOrigin(0.5);
        root.add([disc, scene.add.image(0, y - 136, MENU_ATLAS, "wheel_pointer").setScale(0.5), result]);
      },
    },
    actions: [
      { label: "Обертати", primary: true, disabled: options.spinsLeft === 0, staysOpen: true, run: () => {
        const spin = options.spin();
        popup.disableAction(0);
        popup.setBody("Сьогодні обертань більше немає");
        if (!spin) {
          result.setText("Обертання недоступне");
          return;
        }
        const angle = -360 * spin.index / options.prizes.length;
        const prize = options.prizes[spin.index];
        const finish = () => {
          tween = undefined;
          options.finish();
          const award = prize.coins ? `+${prize.coins} монет` :
            spin.livesAdded ? `+${spin.livesAdded} життя` : "Життя вже повні";
          result.setText(`Виграш · ${award}`);
          audio.play("wheel_prize");
          if (spin.livesAdded > 0) scene.time.delayedCall(SFX_DURATION.wheel_prize, () => audio.play("life_refilled"));
        };
        if (options.reduceMotion) {
          disc.setAngle(angle);
          finish();
        } else {
          result.setText("Колесо обертається…");
          const sectorAngle = 360 / options.prizes.length;
          let sector = 0;
          let lastTick = -Infinity;
          tween = scene.tweens.add({
            targets: disc, angle: 1440 + angle, duration: 3200, ease: "Cubic.Out",
            onUpdate: spinTween => {
              const next = Math.round((spinTween.getValue() ?? 0) / sectorAngle);
              if (next === sector) return;
              sector = next;
              const now = performance.now();
              if (now - lastTick < 35) return;
              lastTick = now;
              audio.play("cell_tick");
            },
            onComplete: finish,
          });
        }
      } },
      { label: "Закрити", run: options.close, tone: "negative" },
    ],
  });
  popup.cleanup.push(() => {
    tween?.remove();
    options.finish();
  });
  return popup;
}
