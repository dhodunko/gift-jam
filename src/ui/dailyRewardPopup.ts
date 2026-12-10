import type Phaser from "phaser";
import type { DailyReward } from "../meta";
import economy from "../meta/economy.json";
import { label } from "../scenes/presentation";
import { dailyCountdown, isDailyCardClaimed } from "./dailyRewardState";
import { MENU_ATLAS } from "./menuPopups";
import { showModal, type Popup } from "./modal";

const rewards = economy.demoBalance.dailyReward;
const INK = "#512d26";

export function showDailyReward(
  scene: Phaser.Scene, read: () => DailyReward, claim: () => void, rollover: () => void, close: () => void,
): Popup {
  const current = read();
  let countdown: Phaser.GameObjects.Text | undefined;
  const popup = showModal(scene, {
    title: "Щоденна нагорода",
    content: {
      height: current.canClaim ? 116 : 160,
      draw(root, top) {
        const cards = scene.add.graphics();
        const text = (x: number, y: number, value: string, size: number, ink = INK) =>
          root.add(label(scene, x, y, value, size, ink));
        root.add(cards);
        let left = -148;
        rewards.forEach(({ coins, lives, timeStock }, index) => {
          const day = index + 1;
          const finalDay = day === rewards.length;
          const today = day === current.day;
          const claimed = isDailyCardClaimed(day, current);
          const width = finalDay ? 50 : 37;
          const height = finalDay ? 116 : 96;
          const x = left + Math.round(width / 2);
          const y = top + (finalDay ? 0 : 10);
          cards.fillStyle(today ? 0xffdfa0 : claimed ? 0xe2ebd4 : finalDay ? 0xffeac0 : 0xf3dfbc)
            .fillRoundedRect(left, y, width, height, 8)
            .lineStyle(today ? 2 : 1, today ? 0x2f6b47 : 0xc89a63)
            .strokeRoundedRect(left, y, width, height, 8);
          text(x, y + 14, `День ${day}`, 10);
          let row = y + 35;
          const amount = (frame: "coin" | "heart" | "time", value: string) => {
            if (frame === "time") {
              cards.fillStyle(0x306c68).fillCircle(x, row, 7)
                .fillRoundedRect(x - 2, row - 9, 4, 3, 1)
                .lineStyle(1, 0xfff3db).lineBetween(x, row - 4, x, row).lineBetween(x, row, x + 3, row + 2);
            } else {
              root.add(scene.add.image(x, row, MENU_ATLAS, frame).setDisplaySize(16, 16));
            }
            text(x, row + 16, value, 11);
            row += 33;
          };
          if (coins) amount("coin", `+${coins}`);
          if (lives) amount("heart", `+${lives}`);
          if (timeStock) amount("time", `+${timeStock}×${economy.time.seconds}с`);
          if (claimed) {
            cards.fillStyle(0x2f6b47).fillCircle(x, y + height - 12, 8)
              .lineStyle(2, 0xfff3db).lineBetween(x - 4, y + height - 12, x - 1, y + height - 9)
              .lineBetween(x - 1, y + height - 9, x + 4, y + height - 15);
          }
          left += width + 4;
        });
        if (!current.canClaim) {
          cards.fillStyle(0xf3dfbc).fillRoundedRect(-148, top + 126, 296, 34, 10);
          countdown = label(scene, 0, top + 143, "", 15, INK);
          root.add(countdown);
        }
      },
    },
    actions: [
      ...(current.canClaim ? [{ label: "Забрати", tone: "positive" as const, primary: true, run: () => {
        const latest = read();
        if (latest.canClaim && latest.day === current.day) claim();
        else rollover();
      } }] : []),
      { label: "Закрити", run: close },
    ],
  });
  const update = () => {
    const latest = read();
    // A day-7 claim followed by midnight resets the visible row to day 1.
    if (latest.day !== current.day || latest.canClaim !== current.canClaim) {
      rollover();
      return;
    }
    countdown?.setText(latest.nextClaimAt === null ? "Наступна нагорода недоступна" :
      `Наступна нагорода через ${dailyCountdown(latest.nextClaimAt, Date.now())}`);
  };
  const tick = scene.time.addEvent({ delay: 1000, loop: true, callback: update });
  popup.cleanup.push(() => tick.remove());
  update();
  return popup;
}
