import Phaser from "phaser";
import { audio } from "./audio/AudioBus";
import { CoinPurchaseResult, type MenuShopItem } from "../meta";
import economy from "../meta/economy.json";
import { avatarFrame, MENU_ATLAS, showMenuShop, showProfile, showWheel } from "../ui/menuPopups";
import { showModal } from "../ui/modal";
import { preloadDialogAtlas } from "../ui/dialogButtons";
import { HEIGHT } from "./geometry";
import { prepareBoardTextures, prepareTable } from "./boardView";
import { playLevel } from "./playLevel";
import { addMenuTree, FURNITURE_ATLAS, menuArt } from "./menuTree";
import { scenePorts } from "./ports";
import { keyboardButtons, label } from "./presentation";
import { DialogFlow, watchScene } from "./sceneFlow";
import { paintPill, WORKSHOP_INK } from "./workshopControls";

interface MenuEntry {
  clear?: { decorationPoints: number };
  leaderboardPage?: number;
  offerLives?: boolean;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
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
const PLAY_X = 195;
const PLAY_Y = 688;
const PLAY_WIDTH = 224;
const DECOR_X = 348;
const DECOR_SIZE = 72;
const COIN_DIGIT_WIDTH = 48;
const number = new Intl.NumberFormat("uk-UA");
const compactNumber = new Intl.NumberFormat("uk-UA", { notation: "compact", maximumFractionDigits: 0 });
const { pointsPerStage, treeStage, maxStage, treeFinishedLabel, finishedLabel } = economy.demoBalance.decoration;
type MenuText = (x: number, y: number, value: string, size: number, ink?: string) => Phaser.GameObjects.Text;
type MenuControl = (x: number, y: number, w: number, h: number, action: () => void) => void;

export class MenuScene extends Phaser.Scene {
  constructor() { super("Menu"); }

  preload(): void {
    const assets = `${import.meta.env.BASE_URL}assets/`;
    preloadDialogAtlas(this);
    const current = scenePorts().meta.currentLevel();
    if (current !== null) {
      const { level } = playLevel(current);
      prepareTable(this, level);
      prepareBoardTextures(this, level);
    }
    if (this.textures.exists(FURNITURE_ATLAS)) return;
    const { stage, points } = scenePorts().meta.decoration();
    const preview = import.meta.env.DEV ? Number(new URLSearchParams(window.location.search).get("decor")) : 0;
    if (Math.max(stage, preview || 0) >= treeStage || points >= treeStage * pointsPerStage) {
      this.load.atlas(FURNITURE_ATLAS, `${assets}furniture.png`, `${assets}furniture.json`);
    }
  }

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
    let revealing = false;
    let pressGeneration = 0;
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
        if (leaving || revealing || dialogs.busy) return;
        audio.play("ui_tap");
        action();
      };
      let pressed: number | undefined;
      let pressedGeneration: number;
      hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        if (!revealing && (pointer.wasTouch || pointer.button === 0)) {
          pressed = pointer.id;
          pressedGeneration = pressGeneration;
        }
      });
      hit.on("pointerup", (pointer: Phaser.Input.Pointer) => {
        if (pressed !== pointer.id) return;
        pressed = undefined;
        if (!pointer.wasCanceled && pressedGeneration === pressGeneration) activate();
      });
      hit.on("pointerout", () => { pressed = undefined; outline.setVisible(false); });
      hit.on("activate", activate);
      hit.on("keyboard-focus", (focused: boolean) => outline.setVisible(focused));
      controls.push(hit);
    };
    const restart = (data: MenuEntry) => { leaving = true; this.scene.restart(data); };

    art("background", 0, 0).setDepth(-2);
    const boardPage = entry.leaderboardPage;
    if (boardPage !== undefined) {
      this.drawLeaderboard(boardPage, text, control, page => restart({ leaderboardPage: page }));
      this.drawNav(true, text, control, () => restart({}));
      watchScene(this, () => {});
    } else {
      const state = meta.state();
      let progress = meta.decoration();
      const preview = import.meta.env.DEV ? new URLSearchParams(window.location.search).get("decor") : null;
      const previewStage = preview !== null && /^\d$/.test(preview) && Number(preview) <= maxStage
        ? Number(preview) : undefined;
      let reduceMotion = state.settings.reduceMotion;
      let suspended = false;
      const tree = addMenuTree(this, previewStage ?? progress.stage, reduceMotion);
      const flyers = [0, 1, 2].map(() => art("star", PLAY_X, PLAY_Y).setOrigin(0.5).setDepth(9).setVisible(false));
      const groups: { container: Phaser.GameObjects.Container; x: number; y: number; delay: number }[] = [];
      let groupStart = this.children.length;
      const group = (x: number, y: number, delay: number) => {
        const container = this.add.container(0, 0, this.children.list.slice(groupStart));
        groups.push({ container, x, y, delay });
        groupStart = this.children.length;
      };
      const moveUi = (out: boolean, done: () => void) => {
        if (reduceMotion) {
          const targets = groups.map(({ container }) => container);
          if (!out) for (const container of targets) container.setVisible(true);
          this.tweens.add({
            targets, alpha: out ? 0 : 1, duration: 110, ease: "Sine.InOut",
            onComplete: () => {
              if (out) for (const container of targets) container.setVisible(false);
              done();
            },
          });
          return;
        }
        let remaining = groups.length;
        for (const { container, x, y, delay } of groups) {
          if (!out) container.setVisible(true);
          this.tweens.add({
            targets: container, x: out ? x : 0, y: out ? y : 0,
            delay, duration: out ? 250 : 300, ease: out ? "Cubic.In" : "Cubic.Out",
            onComplete: () => {
              if (out) container.setVisible(false);
              if (--remaining === 0) done();
            },
          });
        }
      };

      art("cream_chip", 58, 8).setDisplaySize(119, 50);
      art("cream_chip", 178, 8).setDisplaySize(90, 50);
      art("cream_chip", 269, 8).setDisplaySize(62, 50);
      art("avatar_frame", 8, 8);
      art(avatarFrame(meta.profile().avatarIndex), 8, 8);
      art("coin", 63, 22).setDisplaySize(20, 20);
      art("heart", 180, 23).setDisplaySize(18, 18);
      art("decoration_point", 271, 20);
      art("plus", 134, 10).setDisplaySize(38, 44);
      art("plus", 233, 10).setDisplaySize(34, 44);
      art("gear", 334, 8);
      const coinCount = text(109, 33, "", 17);
      const lifeCount = text(215, 33, "", 17);
      const points = text(312, 33, "", 17);
      control(33, 33, 66, 66, () => dialogs.show(once => showProfile(this, meta.profile(), once(() => {}))));
      control(138, 33, 66, 66, () => shop("coins"));
      control(235, 33, 66, 66, () => offer("lives"));
      control(357, 33, 66, 66, () => settings());
      group(0, -72, 0);
      const settings = () => {
        const flags = meta.state().settings;
        dialogs.show((once, live) => ui.showSettings(this, flags.music, flags.sfx, live((music, sfx, reduced) => {
          meta.setSettings(music, sfx, reduced);
          audio.setSettings(music, sfx);
          if (reduced !== undefined && reduced !== reduceMotion) {
            reduceMotion = reduced;
            tree.setReducedMotion(reduced);
            flight?.remove();
            flight = undefined;
            for (const star of flyers) star.setVisible(false);
            points.alpha = counter.alpha = 1;
            displayedPoints = progress.points;
            drawDecoration();
          }
        }), once(() => {}), flags.reduceMotion));
      };
      const shop = (filter?: "coins", message = "") => {
        const { coins, lives, timeStock, settings } = meta.state();
        const items = meta.catalog().filter(item => !filter || item.id.startsWith("coins"));
        dialogs.show(once => showMenuShop(this, coins, lives, meta.maxLives(), timeStock, items, message, settings.reduceMotion,
          once(item => buy(item, result => shop(filter, result), () => shop(filter))), once(() => {})));
      };
      const buy = (item: MenuShopItem, done: (result: string) => void, cancel: () => void) => {
        const price = item.costCoins;
        if (price !== null && price > meta.state().coins) {
          audio.play("insufficient_coins");
          done(RESULTS[CoinPurchaseResult.InsufficientBalance]);
          return;
        }
        dialogs.show(once => ui.showPurchaseConfirm(this, price === null ? `${item.label} · ${usd.format(item.priceUsdCents! / 100)}` : `${item.label} за ${price} монет`,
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
        const price = item.costCoins;
        const short = !full && price !== null && coins < price;
        if (short && !message) audio.play("insufficient_coins");
        const title = isLife ? "Поповнити життя" : "Без реклами";
        const detail = isLife
          ? `Баланс · ${number.format(coins)} монет\nЖиття · ${lives}/${max}${full ? "" : ` → ${max}/${max}`}`
          : "Міжрівнева реклама вимкнеться. Реклама за винагороду залишиться доступною.";
        const status = message || (full ? (isLife ? "Життя повні" : "Придбано") :
          short ? `Потрібно ${price} монет для поповнення` : "");
        const purchase = () => {
          if (!isLife) {
            buy(item, result => offer(id, result), () => offer(id));
            return;
          }
          const result = meta.buyLives();
          if (result === CoinPurchaseResult.Purchased) audio.play("life_refilled");
          if (result === CoinPurchaseResult.InsufficientBalance) audio.play("insufficient_coins");
          offer(id, RESULTS[result]);
        };
        dialogs.show(once => showModal(this, {
          title, body: status ? `${detail}\n\n${status}` : detail,
          actions: [
            ...(!full && !short ? [{ label: isLife ? `Поповнити за ${price} монет` : `Придбати · ${usd.format(item.priceUsdCents! / 100)}`,
              primary: true, run: once(purchase) }] : []),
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

      const tile = (x: number, y: number, frame: string, caption: string, run: () => void) => {
        art("side_tile", x, y).setDisplaySize(68, 72);
        art(frame, x + 18, y + 4).setDisplaySize(32, 32);
        const tileLabel = text(x + 34, y + 51, caption, 14);
        tileLabel.setLineSpacing(15 - tileLabel.getTextMetrics().fontSize);
        control(x + 34, y + 36, 68, 72, run);
      };
      tile(8, 274, "no_ads", "Без\nреклами", () => offer("noAds"));
      tile(8, 354, "wheel_icon", "Колесо\nфортуни", wheel);
      group(-80, 0, 20);
      tile(314, 274, "shop", "Магазин", () => shop());
      group(80, 0, 20);

      const play = meta.currentLevel();
      const difficulty = play === null ? null : meta.difficulty(play);
      const style = DIFFICULTIES[difficulty?.difficulty ?? "normal"];
      const plate = art(style.frame, PLAY_X, PLAY_Y).setOrigin(0.5).setDisplaySize(PLAY_WIDTH, 88);
      const playText = text(PLAY_X, 673, "", 22, "#fff6d9");
      const badge = this.add.graphics();
      const difficultyText = text(PLAY_X, 703, "", 15, "#fff6d9");
      if (play !== null) control(PLAY_X, PLAY_Y, PLAY_WIDTH, 88, () => {
        if (!meta.canPlay()) { offer("lives"); return; }
        leaving = true;
        this.scene.start("Game", { levelId: play });
      });
      group(0, 210, 40);
      refreshHud = () => {
        const { coins, lives } = meta.state();
        coinCount.setFontSize(17).setText(number.format(coins));
        if (coinCount.width > COIN_DIGIT_WIDTH) coinCount.setText(compactNumber.format(coins));
        if (coinCount.width > COIN_DIGIT_WIDTH) {
          coinCount.setFontSize(Math.floor(17 * COIN_DIGIT_WIDTH / coinCount.width));
        }
        lifeCount.setText(`${lives}/${meta.maxLives()}`);
        const needsLives = play !== null && lives === 0;
        plate.setAlpha(play === null ? 0.72 : 1).setTexture(MENU_ATLAS, needsLives ? "play_green" : style.frame);
        playText.setFontSize(needsLives ? 24 : 22).setText(play === null ? "Усі рівні пройдено!" :
          needsLives ? "Поповнити життя" : `Грати · Рівень ${play}`);
        playText.setScale(Math.min(1, (PLAY_WIDTH - 10) / playText.width), 1);
        badge.clear().fillStyle(needsLives ? DIFFICULTIES.normal.chip : style.chip)
          .fillRoundedRect(116, 692, 158, 22, 11).setVisible(play !== null);
        difficultyText.setVisible(play !== null).setText(needsLives
          ? `Немає життів · ${lives}/${meta.maxLives()}` : difficulty ? `${difficulty.symbol}  ${difficulty.label}` : "");
      };

      const half = DECOR_SIZE / 2;
      const left = DECOR_X - half;
      const top = PLAY_Y - half;
      const face = this.add.graphics();
      const glow = this.add.graphics({ x: DECOR_X, y: PLAY_Y })
        .lineStyle(5, 0xffbd46, 0.36).strokeRoundedRect(-half, -half, DECOR_SIZE, DECOR_SIZE, 13)
        .lineStyle(2, 0xfff1ac, 0.95).strokeRoundedRect(-half, -half, DECOR_SIZE, DECOR_SIZE, 13)
        .setVisible(false);
      const ornament = art(NEXT_DECORATION[0], DECOR_X - 16, PLAY_Y + 4).setOrigin(0.5);
      const decorationText = (x: number, y: number, size: number) => text(x, y, "", size)
        .setFontFamily("Trebuchet MS, Arial, sans-serif").setResolution(this.cameras.main.zoom);
      const caption = decorationText(DECOR_X, top + 14, 10).setLineSpacing(-2);
      const counter = decorationText(DECOR_X + 15, PLAY_Y + 4, 14);
      let pulse: Phaser.Tweens.Tween | undefined;
      let flight: Phaser.Tweens.Tween | undefined;
      let displayedPoints = Math.max(0, progress.points - (entry.clear?.decorationPoints ?? 0));

      const drawDecoration = () => {
        const stage = previewStage ?? progress.stage;
        const complete = stage === maxStage;
        const have = Math.max(0, Math.min(pointsPerStage, displayedPoints - stage * pointsPerStage));
        const ready = !revealing && previewStage === undefined && displayedPoints === progress.points
          && progress.pendingStage !== null;
        points.setText(String(displayedPoints)).setScale(Math.min(1, 33 / points.width), 1);
        const furnitureNext = stage >= treeStage && !complete;
        if (complete) caption.setText((progress.completedLabel ?? finishedLabel).replace(" ", "\n"));
        else if (stage === treeStage) caption.setText(treeFinishedLabel.replace(" Далі", "\nДалі"));
        else if (furnitureNext) caption.setText(ready ? "Поставити!" : "До наступного\nпредмета");
        else caption.setText(ready ? "Прикрасити!" : "До наступної\nприкраси");
        caption.setScale(Math.min(1, (DECOR_SIZE - 6) / caption.width), 1);
        const furnitureIcon = `icon_stage_${stage + 1}`;
        if (furnitureNext && this.textures.exists(FURNITURE_ATLAS) && this.textures.get(FURNITURE_ATLAS).has(furnitureIcon)) {
          ornament.setTexture(FURNITURE_ATLAS, furnitureIcon).setScale(0.5);
        } else {
          ornament.setTexture(MENU_ATLAS, complete ? "star" : furnitureNext ? "gift" : NEXT_DECORATION[stage]);
          ornament.setScale(25 / Math.max(ornament.width, ornament.height));
        }
        ornament
          .setPosition(complete ? DECOR_X : DECOR_X - 16, complete ? PLAY_Y + 12 : PLAY_Y + 4);
        counter.setVisible(!complete).setText(`${have}/${pointsPerStage}`).setScale(1);
        face.clear().fillStyle(0x753c2b, 0.45).fillRoundedRect(left, top + 3, DECOR_SIZE, DECOR_SIZE, 12)
          .fillStyle(ready ? 0xffdc83 : 0xffe5af).fillRoundedRect(left, top, DECOR_SIZE, DECOR_SIZE, 12)
          .lineStyle(2, 0x985837).strokeRoundedRect(left, top, DECOR_SIZE, DECOR_SIZE, 12);
        if (!complete) {
          for (let segment = 0; segment < pointsPerStage; segment++) {
            face.fillStyle(segment < have ? 0x2f6b47 : 0xc6a57c)
              .fillRoundedRect(left + 7 + segment * 12, top + 59, 10, 5, 2);
          }
        }
        glow.setVisible(ready);
        if (ready && !reduceMotion) {
          pulse ??= this.tweens.add({
            targets: glow, alpha: 0.4, scale: 1.05, duration: 720, yoyo: true, repeat: -1, ease: "Sine.InOut",
          });
        } else {
          pulse?.remove();
          pulse = undefined;
          glow.setAlpha(1).setScale(1);
        }
      };
      const flyPoint = () => {
        if (displayedPoints >= progress.points) return;
        const arrive = () => {
          displayedPoints++;
          drawDecoration();
          audio.play("decoration_accent");
        };
        if (reduceMotion) {
          flight = this.tweens.add({
            targets: [points, counter], alpha: 0.3, duration: 100, yoyo: true,
            onYoyo: (_tween, target) => { if (target === points) arrive(); },
            onComplete: () => { flight = undefined; flyPoint(); },
          });
          return;
        }
        flight = this.tweens.addCounter({
          from: 0, to: 1, duration: 480, ease: "Linear",
          onUpdate: tween => {
            const time = tween.getValue() ?? 0;
            for (let index = 0; index < flyers.length; index++) {
              const t = Phaser.Math.Clamp((time - 0.08 * index) / 0.84, 0, 1);
              flyers[index].setVisible(t > 0 && t < 1)
                .setPosition(PLAY_X + (DECOR_X - PLAY_X) * t, PLAY_Y - (62 - 9 * index) * Math.sin(Math.PI * t))
                .setScale(0.34 - 0.065 * index).setAlpha(1 - 0.22 * index);
            }
          },
          onComplete: () => {
            for (const star of flyers) star.setVisible(false);
            tree.sparkleAt(DECOR_X, PLAY_Y);
            arrive();
            const count = counter.visible ? counter : points;
            flight = this.tweens.add({
              targets: count, scaleX: count.scaleX * 1.16, scaleY: 1.16,
              duration: 85, yoyo: true, ease: "Sine.Out",
              onComplete: () => { flight = undefined; flyPoint(); },
            });
          },
        });
      };
      control(DECOR_X, PLAY_Y, DECOR_SIZE, DECOR_SIZE, () => {
        if (previewStage !== undefined || displayedPoints !== progress.points || !meta.canPlaceDecoration()) return;
        const stage = meta.placeDecoration();
        if (stage === null) return;
        flight?.remove();
        flight = undefined;
        points.alpha = counter.alpha = 1;
        revealing = true;
        pressGeneration++;
        this.input.enabled = false;
        drawDecoration();
        moveUi(true, () => tree.reveal(stage, () => {
          progress = meta.decoration();
          drawDecoration();
          moveUi(false, () => {
            revealing = false;
            this.input.enabled = !suspended;
            drawDecoration();
          });
        }));
      });
      group(80, 0, 40);
      drawDecoration();
      flyPoint();

      refreshHud();
      this.drawNav(false, text, control, () => restart({ leaderboardPage: 0 }));
      this.add.graphics().fillStyle(0x4d2d23).fillRoundedRect(137, HEIGHT - 105, 116, 21, 9);
      text(195, HEIGHT - 94, `Збірка ${__BUILD__}`, 14, "#fff6d9");
      group(0, 124, 60);
      watchScene(this, hidden => {
        suspended = hidden;
        this.input.enabled = !hidden && !revealing;
        tree.suspend(hidden);
      });
      if (entry.offerLives) offer("lives");
    }

    const stopKeyboard = keyboardButtons(this, controls, () => !leaving && !revealing && !dialogs.busy);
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
    menuArt(this, "teams", 313, 765).setDisplaySize(24, 24).setAlpha(0.7);
    text(65, 811, "Лідерборд", 15, leaderboard ? "#fff6dc" : WORKSHOP_INK);
    text(195, 811, "Головна", 15, leaderboard ? WORKSHOP_INK : "#fff6dc");
    text(325, 800, "Команди", 14, "#695648");
    text(325, 818, "Незабаром", 14, "#695648");
    control(leaderboard ? 195 : 65, 795, 120, 68, switchTab);
  }

  private drawLeaderboard(
    page: number,
    text: MenuText,
    control: MenuControl,
    showPage: (page: number) => void,
  ): void {
    const { rows } = scenePorts().meta.leaderboard();
    const pages = Math.ceil(rows.length / PAGE_SIZE);
    const visible = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    const player = rows.find(row => row.isPlayer);
    const panel = this.add.graphics();
    panel.fillStyle(0x4d2d23, 0.7).fillRoundedRect(13, 47, 364, 677, 23);
    panel.lineStyle(2, 0xf0c689).strokeRoundedRect(13, 47, 364, 677, 23);
    text(195, 86, "Лідерборд", 30, "#fff4d7");
    text(195, 116, "Демонстраційний рейтинг", 14, "#ffe3b3");
    text(44, 147, "№", 14, "#ffe3b3");
    text(173, 147, "Гравець", 14, "#ffe3b3");
    text(319, 147, "Зірки", 14, "#ffe3b3");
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
