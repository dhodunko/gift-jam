import Phaser from "phaser";
import { audio } from "./audio/AudioBus";
import { CoinPurchaseResult, type MenuShopItem } from "../meta";
import economy from "../meta/economy.json";
import { avatarFrame, showMenuShop, showProfile, showWheel } from "../ui/menuPopups";
import { showModal } from "../ui/modal";
import { addMenuTree, menuArt } from "./menuTree";
import { scenePorts } from "./ports";
import { keyboardButtons, label } from "./presentation";
import { DialogFlow, watchScene } from "./sceneFlow";
import { paintPill, WORKSHOP_INK } from "./workshopControls";

interface MenuEntry {
  clear?: { decorationPoints: number; stageUp: boolean };
  leaderboardPage?: number;
  offerLives?: boolean;
}

const RESULTS = {
  [CoinPurchaseResult.Purchased]: "Покупку виконано",
  [CoinPurchaseResult.InsufficientBalance]: "Недостатньо монет",
  [CoinPurchaseResult.Full]: "Запас уже повний",
};
const DIFFICULTIES = {
  normal: { frame: "play_green", chip: 0x264b36 },
  hard: { frame: "play_orange", chip: 0x87451f },
  very_hard: { frame: "play_red", chip: 0x7c2934 },
};
const PAGE_SIZE = 8;
const NEXT_DECORATION = ["santa_with_gifts", "mrs_claus", "garland_lights", "star"];
type MenuText = (x: number, y: number, value: string, size: number, ink?: string) => Phaser.GameObjects.Text;
type MenuControl = (x: number, y: number, w: number, h: number, action: () => void) => void;

export class MenuScene extends Phaser.Scene {
  constructor() { super("Menu"); }

  create(entry: MenuEntry = {}): void {
    const { meta, ui } = scenePorts();
    const { music, sfx } = meta.state().settings;
    audio.setSettings(music, sfx);
    audio.setMusic("menu_loop");
    const text = (x: number, y: number, value: string, size: number, ink = WORKSHOP_INK) =>
      label(this, x, y, value, size, ink);
    const art = (frame: string, x: number, y: number) => menuArt(this, frame, x, y);
    const controls: Phaser.GameObjects.Zone[] = [];
    let leaving = false;
    const dialogs = new DialogFlow(() => { if (!leaving) refreshHud?.(); });
    let refreshHud: (() => void) | undefined;
    const control = (x: number, y: number, width: number, height: number, action: () => void) => {
      const outline = this.add.rectangle(x, y, width - 4, height - 4).setStrokeStyle(2, 0xffdf88).setVisible(false);
      const hit = this.add.zone(x, y, width, height).setInteractive({ useHandCursor: true });
      const sizeHitArea = () => hit.setSize(
        Math.max(width, Math.ceil(44 * this.scale.displayScale.x / this.cameras.main.zoomX)),
        Math.max(height, Math.ceil(44 * this.scale.displayScale.y / this.cameras.main.zoomY)),
      );
      sizeHitArea();
      this.scale.on(Phaser.Scale.Events.RESIZE, sizeHitArea);
      hit.once(Phaser.GameObjects.Events.DESTROY, () => this.scale.off(Phaser.Scale.Events.RESIZE, sizeHitArea));
      const activate = () => {
        if (leaving || dialogs.busy) return;
        audio.play("ui_tap");
        action();
      };
      let pressed: number | undefined;
      hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        if (pointer.wasTouch || pointer.button === 0) pressed = pointer.id;
      });
      hit.on("pointerup", (pointer: Phaser.Input.Pointer) => {
        if (pressed !== pointer.id) return;
        pressed = undefined;
        if (!pointer.wasCanceled) activate();
      });
      hit.on("pointerout", () => { pressed = undefined; outline.setVisible(false); });
      hit.on("activate", activate);
      hit.on("keyboard-focus", (focused: boolean) => outline.setVisible(focused));
      controls.push(hit);
    };
    const restart = (data: MenuEntry) => { leaving = true; this.scene.restart(data); };

    art("background", 0, 0);
    const boardPage = entry.leaderboardPage;
    if (boardPage !== undefined) {
      this.drawLeaderboard(boardPage, text, control, page => restart({ leaderboardPage: page }));
      this.drawNav(true, text, control, () => restart({}));
      watchScene(this, () => {});
    } else {
      const state = meta.state();
      const progress = meta.decoration();
      const preview = import.meta.env.DEV ? new URLSearchParams(window.location.search).get("decor") : null;
      const previewStage = preview !== null && /^[0-4]$/.test(preview) ? Number(preview) : undefined;
      const stage = previewStage ?? progress.stage;
      const reduceMotion = state.settings.reduceMotion;
      const tree = addMenuTree(this, stage, previewStage === undefined && entry.clear?.stageUp === true, reduceMotion);

      art("cream_chip", 52, 6);
      art("cream_chip", 159, 6).setDisplaySize(104, 50);
      art("cream_chip", 264, 6).setDisplaySize(72, 50);
      art("avatar_frame", 3, 6);
      art(avatarFrame(meta.profile().avatarIndex), 3, 6);
      art("coin", 58, 18);
      art("heart", 165, 18);
      art("decoration_point", 270, 18);
      art("plus", 112, 8);
      art("plus", 217, 8);
      art("gear", 338, 6);
      const coinCount = text(99, 31, "", 17);
      const lifeCount = text(202, 31, "", 17);
      const points = text(312, 31, String(progress.points), 17);
      const play = meta.currentLevel();
      const difficulty = play === null ? null : meta.difficulty(play);
      const style = DIFFICULTIES[difficulty?.difficulty ?? "normal"];
      const plate = art(style.frame, 23, 645);
      const playText = text(195, 673, "", 26, "#fff6d9");
      const badge = this.add.graphics().fillStyle(style.chip).fillRoundedRect(116, 692, 158, 22, 11);
      const difficultyText = text(195, 703, difficulty ? `${difficulty.symbol}  ${difficulty.label}` : "", 14, "#fff6d9");
      refreshHud = () => {
        const { coins, lives } = meta.state();
        coinCount.setText(String(coins)).setScale(Math.min(1, 33 / coinCount.width), 1);
        lifeCount.setText(`${lives}/${meta.maxLives()}`);
        const playable = play !== null && lives > 0;
        plate.setAlpha(playable ? 1 : 0.72);
        playText.setText(play === null ? "Усі рівні пройдено!" : playable ? `Грати · Рівень ${play}` : "Немає життів");
        badge.setVisible(play !== null);
        difficultyText.setVisible(play !== null).setText(playable && difficulty
          ? `${difficulty.symbol}  ${difficulty.label}` : "Поповнити життя");
      };

      const settings = () => {
        const flags = meta.state().settings;
        dialogs.show((once, live) => ui.showSettings(this, flags.music, flags.sfx, live((music, sfx, reduced) => {
          meta.setSettings(music, sfx, reduced);
          audio.setSettings(music, sfx);
          if (reduced !== undefined) tree.setReducedMotion(reduced);
        }), once(() => {}), flags.reduceMotion));
      };
      const shop = (filter?: "coins", message = "") => {
        const { coins, lives, timeStock } = meta.state();
        const items = meta.catalog().filter(item => !filter || item.id.startsWith("coins"));
        dialogs.show(once => showMenuShop(this, coins, lives, meta.maxLives(), timeStock, items, message,
          once(item => buy(item, result => shop(filter, result), () => shop(filter))), once(() => {})));
      };
      const buy = (item: MenuShopItem, done: (result: string) => void, cancel: () => void) => {
        const price = item.costCoins;
        if (price !== null && price > meta.state().coins) {
          audio.play("insufficient_coins");
          done(RESULTS[CoinPurchaseResult.InsufficientBalance]);
          return;
        }
        dialogs.show(once => ui.showPurchaseConfirm(this, price === null ? item.label : `${item.label} за ${price} монет`,
          once(() => {
            if (item.id === "lives" || item.id === "time") {
              const lives = item.id === "lives";
              const result = lives ? meta.buyLives() : meta.buyTimeStock();
              if (result === CoinPurchaseResult.Purchased) audio.play(lives ? "life_refilled" : "purchase_success");
              if (result === CoinPurchaseResult.InsufficientBalance) audio.play("insufficient_coins");
              done(RESULTS[result]);
            } else dialogs.wait<boolean>(finish => meta.purchase(item.id, true, finish), granted => {
              if (granted) audio.play("purchase_success");
              done(granted ? "Покупку виконано" : "Покупка недоступна");
            });
          }), once(cancel)));
      };
      const offer = (id: "lives" | "noAds", message = "") => {
        const item = meta.catalog().find(item => item.id === id);
        if (!item) return;
        const { coins, lives, noAds } = meta.state();
        const max = meta.maxLives();
        const isLife = id === "lives";
        const full = isLife ? lives >= max : noAds;
        const short = item.costCoins !== null && coins < item.costCoins;
        if (short && !full && !message) audio.play("insufficient_coins");
        const title = isLife ? (lives === 0 ? "Немає життів" : "Поповнити життя") : "Без реклами";
        const detail = isLife
          ? `Життя · ${lives}/${max}\nПовне поповнення · ${item.costCoins} монет`
          : "Міжрівнева реклама вимкнеться. Реклама за винагороду залишиться доступною.";
        const status = full ? (isLife ? "Життя повні" : "Придбано") : short ? "Недостатньо монет" : message;
        dialogs.show(once => showModal(this, {
          title, body: status ? `${detail}\n\n${status}` : detail,
          actions: [
            ...(!full && !short ? [{ label: isLife ? "Поповнити" : "Придбати · Демо", primary: true,
              run: once(() => buy(item, result => offer(id, result), () => offer(id))) }] : []),
            ...(short ? [{ label: "Магазин монет", primary: true, run: once(() => shop("coins")) }] : []),
            { label: "Закрити", run: once(() => {}) },
          ],
        }));
      };
      const wheel = () => {
        let spinId: number | null = null;
        const { spinsLeft } = meta.wheelState();
        dialogs.show(once => showWheel(this, {
          prizes: meta.wheelPrizes(), spinsLeft, reduceMotion: meta.state().settings.reduceMotion,
          spin: () => {
            const previousLives = meta.state().lives;
            const index = meta.spin(Math.random);
            if (index === null) return null;
            spinId = meta.wheelState().spinId;
            return { index, livesAdded: meta.state().lives - previousLives };
          },
          finish: () => {
            if (spinId === null) return;
            meta.finishSpin(spinId);
            spinId = null;
            if (!leaving) refreshHud?.();
          },
          close: once(() => {}),
        }));
      };

      control(33, 33, 66, 66, () => dialogs.show(once => showProfile(this, meta.profile(), once(() => {}))));
      control(135, 33, 66, 66, () => shop("coins"));
      control(240, 33, 66, 66, () => offer("lives"));
      control(357, 33, 66, 66, settings);
      const tile = (x: number, y: number, frame: string, caption: string, run: () => void) => {
        art("side_tile", x, y);
        art(frame, x + 14, y + 4);
        text(x + 32, y + 54, caption, 11).setLineSpacing(-2);
        control(x + 32, y + 36, 68, 72, run);
      };
      tile(5, 274, "no_ads", "Без\nреклами", () => offer("noAds"));
      tile(5, 353, "wheel_icon", "Колесо\nфортуни", wheel);
      tile(321, 274, "shop", "Магазин", () => shop());

      const progressLabels = [points];
      if (stage < 4) {
        paintPill(this.add.graphics(), 195, 613, 270, 46);
        art("progress_badge", 178, 568);
        const next = art(NEXT_DECORATION[stage], 195, 585).setOrigin(0.5);
        next.setScale(24 / Math.max(next.width, next.height));
        const { have, need } = progress.progressToNext;
        progressLabels.push(text(195, 612,
          `До наступної прикраси: ${have}/${need || economy.demoBalance.decoration.pointsPerStage}`, 17));
      }
      if (entry.clear?.decorationPoints && !reduceMotion) {
        this.tweens.add({ targets: progressLabels, scale: 1.08, duration: 240, yoyo: true, ease: "Sine.InOut" });
      }
      if (play !== null) control(195, 688, 344, 88, () => {
        if (!meta.canPlay()) { offer("lives"); return; }
        leaving = true;
        this.scene.start("Game", { levelId: play });
      });

      refreshHud();
      this.drawNav(false, text, control, () => restart({ leaderboardPage: 0 }));
      watchScene(this, hidden => tree.suspend(hidden));
      if (entry.offerLives) offer("lives");
    }

    const stopKeyboard = keyboardButtons(this, controls, () => !leaving && !dialogs.busy);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      leaving = true;
      dialogs.close();
      stopKeyboard();
    });
  }

  private drawNav(
    leaderboard: boolean,
    text: MenuText,
    control: MenuControl,
    switchTab: () => void,
  ): void {
    menuArt(this, "nav_bar", -6, 753);
    menuArt(this, "nav_active", leaderboard ? 7 : 137, 759);
    menuArt(this, "trophy", 49, 768);
    if (leaderboard) this.add.circle(195, 784, 17, 0x527050);
    menuArt(this, "home", 179, 768);
    menuArt(this, "teams", 309, 764).setAlpha(0.65);
    text(65, 811, "Лідерборд", 15, leaderboard ? "#fff6dc" : WORKSHOP_INK);
    text(195, 811, "Головна", 15, leaderboard ? WORKSHOP_INK : "#fff6dc");
    text(325, 800, "Команди", 14, "#695648");
    text(325, 818, "Незабаром", 11, "#695648");
    control(leaderboard ? 195 : 65, 795, 120, 68, switchTab);
  }

  private drawLeaderboard(
    page: number,
    text: MenuText,
    control: MenuControl,
    showPage: (page: number) => void,
  ): void {
    const { rows, label } = scenePorts().meta.leaderboard();
    const pages = Math.ceil(rows.length / PAGE_SIZE);
    const visible = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    const player = rows.find(row => row.isPlayer);
    const panel = this.add.graphics();
    panel.fillStyle(0x4d2d23, 0.7).fillRoundedRect(13, 47, 364, 677, 23);
    panel.lineStyle(2, 0xf0c689).strokeRoundedRect(13, 47, 364, 677, 23);
    text(195, 86, "Лідерборд", 30, "#fff4d7");
    text(195, 116, `${label} · демо`, 13, "#ffe3b3");
    text(42, 147, "№", 14, "#ffe3b3");
    text(155, 147, "Гравець", 14, "#ffe3b3");
    text(326, 147, "Зірки", 14, "#ffe3b3");
    const drawRow = (row: typeof rows[number], y: number) => {
      panel.fillStyle(row.isPlayer ? 0x285d46 : 0xffedce).fillRoundedRect(25, y - 24, 340, 48, 12);
      if (row.isPlayer) panel.lineStyle(2, 0xf5cf76).strokeRoundedRect(25, y - 24, 340, 48, 12);
      const ink = row.isPlayer ? "#fff4d7" : WORKSHOP_INK;
      text(44, y, String(row.rank), 16, ink);
      menuArt(this, "avatar_frame", 62, y - 17).setDisplaySize(33, 34);
      menuArt(this, avatarFrame(row.avatarIndex), 62, y - 17).setDisplaySize(33, 34);
      const name = text(105, y, row.name, 16, ink).setOrigin(0, 0.5);
      name.setScale(Math.min(1, 178 / name.width), 1);
      menuArt(this, "star", 294, y - 10).setDisplaySize(20, 20);
      text(334, y, String(row.stars), 17, ink);
    };
    visible.forEach((row, index) => drawRow(row, 182 + index * 54));
    if (player && !visible.includes(player)) drawRow(player, 624);
    text(195, 685, `${page + 1} / ${pages}`, 16, "#fff4d7");
    for (const [x, step, arrow] of [[74, -1, "‹"], [316, 1, "›"]] as const) {
      const next = page + step;
      if (next < 0 || next >= pages) continue;
      paintPill(panel, x, 685, 56, 52);
      text(x, 683, arrow, 30);
      control(x, 685, 56, 54, () => showPage(next));
    }
  }
}
