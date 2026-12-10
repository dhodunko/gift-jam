import Phaser from "phaser";
import { coinAmount, formatNumber, getLocale, onLocaleChange, plural, t } from "../i18n";
import { audio } from "./audio/AudioBus";
import { CoinPurchaseResult, type MenuShopItem, type MilestoneReward, type Reward } from "../meta";
import economy from "../meta/economy.json";
import { showDailyReward } from "../ui/dailyRewardPopup";
import { avatarFrame, MENU_ATLAS, showMenuShop, showProfile, showWheel } from "../ui/menuPopups";
import { showModal } from "../ui/modal";
import { ScrollArea } from "../ui/scroll";
import { preloadDialogAtlas } from "../ui/dialogButtons";
import { HEIGHT, WIDTH } from "./geometry";
import { prepareBoardTextures, prepareTable } from "./boardView";
import { playLevel } from "./playLevel";
import { addMenuTree, FURNITURE_ATLAS, menuArt } from "./menuTree";
import { scenePorts } from "./ports";
import { keyboardButtons, label } from "./presentation";
import { DialogFlow, watchScene } from "./sceneFlow";
import { WORKSHOP_INK } from "./workshopControls";
import { showLoadingPanel } from "./loadingPanel";

interface MenuEntry {
  clear?: { decorationPoints: number };
  leaderboard?: boolean;
  offerLives?: boolean;
}

const RESULTS = {
  [CoinPurchaseResult.Purchased]: "shop.purchased",
  [CoinPurchaseResult.InsufficientBalance]: "shop.insufficient",
  [CoinPurchaseResult.Full]: "shop.stockFull",
};
const DIFFICULTIES = {
  normal: { frame: "play_green", chip: 0x264b36 },
  hard: { frame: "play_orange", chip: 0x87451f },
  very_hard: { frame: "play_red", chip: 0x7c2934 },
};
const NEXT_DECORATION = ["santa_with_gifts", "mrs_claus", "garland_lights", "star"];
const PLAY_X = 195;
const PLAY_Y = 688;
const PLAY_WIDTH = 224;
const DECOR_X = 348;
const DECOR_SIZE = 72;
const COIN_DIGIT_WIDTH = 48;
const SIDE_INSET = 16;
const TILE_WIDTH = 68;
const TILE_HEIGHT = 72;
const TILE_TOP = 182;
const TILE_STEP = 80;
const RIGHT_TILE = WIDTH - SIDE_INSET - TILE_WIDTH;
const MILESTONE_Y = 145;
const MILESTONE_WIDTH = 220;
const MILESTONE_STAR_X = PLAY_X + MILESTONE_WIDTH / 2;
const { pointsPerStage, treeStage, maxStage } = economy.demoBalance.decoration;
type MenuText = (x: number, y: number, value: string, size: number, ink?: string) => Phaser.GameObjects.Text;
type MenuControl = (x: number, y: number, w: number, h: number, action: () => void) => void;

function fitText(label: Phaser.GameObjects.Text, size: number, width: number): void {
  label.setFontSize(size);
  while (label.width > width && size > 1) label.setFontSize(--size);
}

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
    if (!this.textures.exists(FURNITURE_ATLAS)) {
      const { stage, points } = scenePorts().meta.decoration();
      const preview = import.meta.env.DEV ? Number(new URLSearchParams(window.location.search).get("decor")) : 0;
      if (Math.max(stage, preview || 0) >= treeStage || points >= treeStage * pointsPerStage) {
        this.load.atlas(FURNITURE_ATLAS, `${assets}furniture.png`, `${assets}furniture.json`);
      }
    }
    if (!this.scene.isActive("Boot")) showLoadingPanel(this);
  }

  create(entry: MenuEntry = {}): void {
    const { meta, ui } = scenePorts();
    const { music, sfx, reduceMotion: savedReduceMotion } = meta.state().settings;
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
        Math.max(width, Math.ceil(48 * this.scale.displayScale.x / this.cameras.main.zoomX)),
        Math.max(height, Math.ceil(48 * this.scale.displayScale.y / this.cameras.main.zoomY)),
      );
      sizeHitArea();
      this.scale.on(Phaser.Scale.Events.RESIZE, sizeHitArea);
      hit.once(Phaser.GameObjects.Events.DESTROY, () => this.scale.off(Phaser.Scale.Events.RESIZE, sizeHitArea));
      const activate = () => {
        if (leaving || revealing || dialogs.busy || !hit.input?.enabled) return;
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
      return (enabled: boolean) => {
        hit.input!.enabled = enabled;
        if (!enabled) {
          pressed = undefined;
          outline.setVisible(false);
        }
      };
    };
    const restart = (data: MenuEntry) => { leaving = true; this.scene.restart(data); };
    const openLeaderboard = () => restart({ leaderboard: true });

    art("background", 0, 0).setDepth(-2);
    if (entry.leaderboard) {
      this.drawLeaderboard(text, savedReduceMotion);
      this.drawNav(true, text, control, () => restart({}));
      watchScene(this, () => {});
    } else {
      const state = meta.state();
      const locale = getLocale();
      const compactNumber = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 0 });
      const usd = new Intl.NumberFormat(locale, { style: "currency", currency: "USD" });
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
            onUpdate: () => container.setPosition(Math.round(container.x), Math.round(container.y)),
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
      control(33, 33, 66, 66, () => dialogs.show(once => showProfile(this, meta.profile(), once(() => {}), reduceMotion)));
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
            drawMilestone();
            rewardFly?.remove();
            rewardGift.setVisible(false);
            flight?.remove();
            flight = undefined;
            for (const star of flyers) star.setVisible(false);
            points.alpha = counter.alpha = 1;
            displayedPoints = progress.points;
            drawDecoration();
          }
        }), once(() => {}), flags.reduceMotion, once(() => {
          leaving = true;
          this.scene.start("Comic", { replay: true });
        })));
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
          done(t(RESULTS[CoinPurchaseResult.InsufficientBalance]));
          return;
        }
        dialogs.show(once => ui.showPurchaseConfirm(this, price === null ? `${item.label} · ${usd.format(item.priceUsdCents! / 100)}` : item.label,
          once(() => {
            if (item.id === "lives" || item.id === "time") {
              const lives = item.id === "lives";
              const result = lives ? meta.buyLives() : meta.buyTimeStock();
              if (result === CoinPurchaseResult.Purchased) audio.play(lives ? "life_refilled" : "purchase_success");
              if (result === CoinPurchaseResult.InsufficientBalance) audio.play("insufficient_coins");
              done(t(RESULTS[result]));
            } else dialogs.wait<boolean>(finish => meta.purchase(item.id, true, finish), granted => {
              if (granted) audio.play("purchase_success");
              done(t(granted ? "shop.purchased" : "shop.unavailable"));
            });
          }), once(cancel), price));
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
        const title = t(isLife ? "shop.offer.lives" : "menu.noAds");
        const detail = isLife
          ? t("menu.livesBalance", { coins: coinAmount(coins), lives, max, refill: full ? "" : ` → ${max}/${max}` })
          : t("menu.noAdsInfo");
        const status = message || (full ? t(isLife ? "shop.livesFull" : "shop.owned") :
          short ? t("menu.livesNeeded", { price: coinAmount(price) }) : "");
        const purchase = () => {
          if (!isLife) {
            buy(item, result => offer(id, result), () => offer(id));
            return;
          }
          const result = meta.buyLives();
          if (result === CoinPurchaseResult.Purchased) audio.play("life_refilled");
          if (result === CoinPurchaseResult.InsufficientBalance) audio.play("insufficient_coins");
          offer(id, t(RESULTS[result]));
        };
        dialogs.show(once => showModal(this, {
          title, body: status ? `${detail}\n\n${status}` : detail,
          actions: [
            ...(!full && !short ? [{ label: isLife
              ? t("menu.refillFor", { price: plural("amount.coinsAcc", price!) })
              : t("menu.buyFor", { price: usd.format(item.priceUsdCents! / 100) }),
              primary: true, run: once(purchase) }] : []),
            ...(short ? [{ label: t("menu.coinsShop"), primary: true, run: once(() => shop("coins")) }] : []),
            { label: t("action.close"), run: once(() => {}) },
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
            updateRewardBadges();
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

      const tile = (x: number, y: number, frame: string, run: () => void) => {
        art("side_tile", x, y).setDisplaySize(TILE_WIDTH, TILE_HEIGHT);
        const centerX = x + TILE_WIDTH / 2;
        const centerY = y + TILE_HEIGHT / 2;
        const icon = this.add.image(centerX, centerY, MENU_ATLAS, frame);
        icon.setScale(37 / Math.max(icon.width, icon.height));
        control(centerX, centerY, TILE_WIDTH, TILE_HEIGHT, run);
      };
      const daily = () => dialogs.show(once => showDailyReward(this, () => meta.getDailyReward(), once(() => {
        const previousLives = meta.state().lives;
        const reward = meta.claimDailyReward();
        if (!reward) { daily(); return; }
        refreshHud?.();
        updateRewardBadges();
        showReward({ ...reward, lives: meta.state().lives - previousLives });
      }), once(daily), once(() => {}), reduceMotion));
      tile(SIDE_INSET, TILE_TOP, "shop", () => shop());
      tile(SIDE_INSET, TILE_TOP + TILE_STEP, "no_ads", () => offer("noAds"));
      tile(SIDE_INSET, TILE_TOP + 2 * TILE_STEP, "trophy", openLeaderboard);
      group(-92, 0, 20);
      tile(RIGHT_TILE, TILE_TOP, "wheel_icon", wheel);
      const freeSpinBadge = art("star", RIGHT_TILE + TILE_WIDTH - 9, TILE_TOP + 9)
        .setOrigin(0.5).setDisplaySize(18, 18);
      tile(RIGHT_TILE, TILE_TOP + TILE_STEP, "gift", daily);
      const dailyBadge = this.add.circle(RIGHT_TILE + TILE_WIDTH - 9, TILE_TOP + TILE_STEP + 9, 5, 0xbd2b3c)
        .setStrokeStyle(2, 0xfff3db);
      const updateRewardBadges = () => {
        freeSpinBadge.setVisible(meta.wheelState().spinsLeft > 0);
        dailyBadge.setVisible(meta.getDailyReward().canClaim);
      };
      this.time.addEvent({ delay: 1000, loop: true, callback: updateRewardBadges });
      updateRewardBadges();
      group(92, 0, 20);

      const milestoneGlow = this.add.graphics().lineStyle(5, 0xffdc75, 0.55)
        .strokeRoundedRect(82, MILESTONE_Y - 11, 226, 22, 11);
      const milestoneBar = this.add.graphics();
      const milestoneStar = art("star", MILESTONE_STAR_X, MILESTONE_Y)
        .setOrigin(0.5).setDisplaySize(36, 36);
      const milestoneTarget = text(MILESTONE_STAR_X, MILESTONE_Y + 2, "", 12);
      const milestoneCount = text(PLAY_X, MILESTONE_Y - 19, "", 13, "#fff4db")
        .setStroke("#30231f", 3);
      const milestoneClaim = text(PLAY_X, MILESTONE_Y + 18, t("milestone.claim"), 13, "#ffeb9c")
        .setStroke("#30231f", 3);
      fitText(milestoneClaim, 13, MILESTONE_WIDTH);
      let milestonePulse: Phaser.Tweens.Tween | undefined;
      const enableMilestone = control(202, MILESTONE_Y, 244, 48, () => {
        const reward = meta.claimMilestone();
        if (!reward) return;
        drawMilestone();
        refreshHud?.();
        showReward(reward);
      });
      const drawMilestone = () => {
        const { nextMilestone, into, span, claimable } = meta.getMilestoneProgress();
        const complete = nextMilestone === null;
        const left = PLAY_X - MILESTONE_WIDTH / 2;
        milestoneBar.clear().fillStyle(0x55382d, 0.6)
          .fillRoundedRect(left, MILESTONE_Y - 6, MILESTONE_WIDTH, 16, 8)
          .fillStyle(0xffedc6).fillRoundedRect(left, MILESTONE_Y - 8, MILESTONE_WIDTH, 16, 8);
        if (!complete && into > 0) {
          const width = Math.round(MILESTONE_WIDTH * into / span);
          milestoneBar.fillStyle(0x347650).fillRoundedRect(left, MILESTONE_Y - 8, width, 16, Math.min(8, width / 2));
        }
        milestoneCount.setY(complete ? MILESTONE_Y : MILESTONE_Y - 19)
          .setColor(complete ? WORKSHOP_INK : "#fff4db").setStroke("#30231f", complete ? 0 : 3)
          .setText(complete ? t("milestone.complete") : t("milestone.progress", { cleared: into, target: span }));
        fitText(milestoneCount, 13, MILESTONE_WIDTH - 12);
        milestoneStar.setVisible(!complete);
        milestoneTarget.setVisible(!complete).setText(nextMilestone === null ? "" : String(nextMilestone));
        milestoneClaim.setVisible(claimable);
        milestoneGlow.setVisible(claimable);
        enableMilestone(claimable);
        if (claimable && !reduceMotion) {
          milestonePulse ??= this.tweens.add({
            targets: milestoneGlow, alpha: 0.25, duration: 650, yoyo: true, repeat: -1, ease: "Sine.InOut",
          });
        } else {
          milestonePulse?.remove();
          milestonePulse = undefined;
          milestoneGlow.setAlpha(1);
        }
      };
      drawMilestone();
      group(0, -185, 20);

      const rewardY = 602;
      const toast = this.add.container(PLAY_X, rewardY).setVisible(false);
      const toastPanel = this.add.graphics().fillStyle(0x5a3829, 0.6).fillRoundedRect(-116, -20, 232, 52, 14)
        .fillStyle(0xffe29a).fillRoundedRect(-116, -24, 232, 52, 14)
        .lineStyle(2, 0xfff4ca).strokeRoundedRect(-116, -24, 232, 52, 14);
      const rewardTitle = text(0, -11, "", 13, "#633c29");
      const rewardText = text(0, 9, "", 17);
      toast.add([toastPanel, rewardTitle, rewardText]);
      const rewardGift = art("gift", 0, 0).setOrigin(0.5).setDisplaySize(22, 26).setVisible(false);
      let rewardFade: Phaser.Tweens.Tween | undefined;
      let rewardFly: Phaser.Tweens.Tween | undefined;
      const showReward = (reward: Reward | MilestoneReward) => {
        const milestone = "booster" in reward;
        audio.play("purchase_success");
        rewardFade?.remove();
        rewardFly?.remove();
        rewardGift.setVisible(false);
        fitText(rewardTitle.setText(t(milestone ? "milestone.collected" : "daily.collected")), 13, 212);
        if (milestone) {
          rewardText.setText(reward.booster
            ? t("milestone.booster", { count: reward.boosterCount, booster: t(`booster.${reward.booster}`) })
            : `+${coinAmount(reward.coins)}`);
        } else {
          rewardText.setText([
            reward.coins ? `+${coinAmount(reward.coins)}` : "",
            reward.timeStock ? t("reward.time", { count: reward.timeStock, duration: t("amount.seconds", { count: economy.time.seconds }) }) : "",
            reward.lives ? `+${reward.lives} ❤` : "",
          ].filter(Boolean).join(", ") || t("shop.livesFull"));
        }
        fitText(rewardText, 17, 212);
        toast.setAlpha(1).setVisible(true);
        rewardFade = this.tweens.add({
          targets: toast, alpha: 0, delay: 2150, duration: 240, onComplete: () => toast.setVisible(false),
        });
        if (milestone) {
          tree.sparkleAt(PLAY_X - 85, rewardY);
          tree.sparkleAt(PLAY_X + 85, rewardY);
          tree.sparkleAt(MILESTONE_STAR_X, MILESTONE_Y);
        }
        if (milestone || reduceMotion) return;
        const fromX = RIGHT_TILE + TILE_WIDTH / 2;
        const fromY = TILE_TOP + TILE_STEP + TILE_HEIGHT / 2;
        rewardGift.setPosition(fromX, fromY).setVisible(true);
        rewardFly = this.tweens.addCounter({
          from: 0, to: 1, duration: 440, ease: "Sine.InOut",
          onUpdate: tween => {
            const t = tween.getValue() ?? 0;
            rewardGift.setPosition(Math.round(fromX + (PLAY_X - fromX) * t - 28 * Math.sin(Math.PI * t)),
              Math.round(fromY + (rewardY - fromY) * t));
          },
          onComplete: () => {
            rewardGift.setVisible(false);
            tree.sparkleAt(PLAY_X, rewardY);
          },
        });
      };
      group(0, 290, 40);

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
        coinCount.setFontSize(17).setText(formatNumber(coins));
        if (coinCount.width > COIN_DIGIT_WIDTH) coinCount.setText(compactNumber.format(coins));
        if (coinCount.width > COIN_DIGIT_WIDTH) {
          coinCount.setFontSize(Math.floor(17 * COIN_DIGIT_WIDTH / coinCount.width));
        }
        lifeCount.setText(`${lives}/${meta.maxLives()}`);
        const needsLives = play !== null && lives === 0;
        const showPlayIcon = play !== null && !needsLives;
        plate.setAlpha(play === null ? 0.72 : 1).setTexture(MENU_ATLAS, needsLives ? "play_green" : style.frame);
        playText.setText(play === null ? t("menu.complete") :
          needsLives ? t("shop.offer.lives") : t("game.level", { level: play }));
        const iconSpace = showPlayIcon ? 32 : 0;
        fitText(playText, needsLives ? 24 : 22, PLAY_WIDTH - 10 - iconSpace);
        playText.setX(PLAY_X + iconSpace / 2);
        badge.clear();
        if (showPlayIcon) {
          const x = playText.x - playText.width / 2 - 20;
          const y = playText.y;
          badge.fillStyle(0x000000, 0.28).fillRoundedRect(x - 12, y - 12, 24, 24, 7);
          badge.fillStyle(0xffffff).fillTriangle(x - 4, y - 6, x - 4, y + 6, x + 6, y);
        }
        badge.fillStyle(needsLives ? DIFFICULTIES.normal.chip : style.chip)
          .fillRoundedRect(116, 692, 158, 22, 11).setVisible(play !== null);
        difficultyText.setVisible(play !== null).setText(needsLives
          ? t("menu.noLives", { lives, max: meta.maxLives() }) : difficulty ? `${difficulty.symbol}  ${difficulty.label}` : "");
        fitText(difficultyText, 15, 148);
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
        .setFontFamily("Trebuchet MS, Arial, sans-serif");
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
        points.setText(String(displayedPoints));
        fitText(points, 17, 33);
        const furnitureNext = stage >= treeStage && !complete;
        if (complete) caption.setText(t("menu.decorFinished"));
        else if (stage === treeStage && !ready) caption.setText(t("menu.treeFinished"));
        else if (furnitureNext) {
          const name = t(`menu.furniture.${stage + 1}`);
          caption.setText(ready ? t("menu.place", { item: name }) : name);
        } else caption.setText(t(ready ? "menu.decorate" : "menu.nextDecoration"));
        fitText(caption, 10, DECOR_SIZE - 6);
        const furnitureIcon = `icon_stage_${stage + 1}`;
        if (furnitureNext && this.textures.exists(FURNITURE_ATLAS) && this.textures.get(FURNITURE_ATLAS).has(furnitureIcon)) {
          ornament.setTexture(FURNITURE_ATLAS, furnitureIcon).setScale(0.5);
        } else {
          ornament.setTexture(MENU_ATLAS, complete ? "star" : furnitureNext ? "gift" : NEXT_DECORATION[stage]);
          ornament.setScale(25 / Math.max(ornament.width, ornament.height));
        }
        ornament
          .setPosition(complete ? DECOR_X : DECOR_X - 16, complete ? PLAY_Y + 12 : PLAY_Y + 4);
        counter.setVisible(!complete).setText(`${have}/${pointsPerStage}`);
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
                .setPosition(Math.round(PLAY_X + (DECOR_X - PLAY_X) * t),
                  Math.round(PLAY_Y - (62 - 9 * index) * Math.sin(Math.PI * t)))
                .setScale(0.34 - 0.065 * index).setAlpha(1 - 0.22 * index);
            }
          },
          onComplete: () => {
            for (const star of flyers) star.setVisible(false);
            tree.sparkleAt(DECOR_X, PLAY_Y);
            arrive();
            const count = counter.visible ? counter : points;
            flight = this.tweens.add({
              targets: count, alpha: 0.55,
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
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, onLocaleChange(drawDecoration));
      flyPoint();

      refreshHud();
      this.drawNav(false, text, control, openLeaderboard);
      if (new URLSearchParams(window.location.search).get("cheats") === "1") {
        this.add.graphics().fillStyle(0x4d2d23).fillRoundedRect(137, HEIGHT - 105, 116, 21, 9);
        fitText(text(195, HEIGHT - 94, t("common.build", { build: __BUILD__ }), 14, "#fff6d9"), 14, 108);
      }
      group(0, 124, 60);
      watchScene(this, hidden => {
        suspended = hidden;
        this.input.enabled = !hidden && !revealing;
        tree.suspend(hidden);
        if (!hidden) updateRewardBadges();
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
    fitText(text(65, 811, t("menu.leaderboard"), 15, leaderboard ? "#fff6dc" : WORKSHOP_INK), 15, 112);
    fitText(text(195, 811, t("menu.home"), 15, leaderboard ? WORKSHOP_INK : "#fff6dc"), 15, 112);
    fitText(text(325, 800, t("menu.teams"), 14, "#695648"), 14, 112);
    fitText(text(325, 818, t("menu.soon"), 14, "#695648"), 14, 112);
    control(leaderboard ? 195 : 65, 795, 120, 68, switchTab);
  }

  private drawLeaderboard(text: MenuText, reduceMotion: boolean): void {
    const { rows } = scenePorts().meta.leaderboard();
    const player = rows.find(row => row.isPlayer);
    const panel = this.add.graphics();
    panel.fillStyle(0x4d2d23, 0.7).fillRoundedRect(13, 47, 364, 677, 23);
    panel.lineStyle(2, 0xf0c689).strokeRoundedRect(13, 47, 364, 677, 23);
    fitText(text(195, 86, t("menu.leaderboard"), 30, "#fff4d7"), 30, 330);
    fitText(text(195, 116, t("menu.demoRanking"), 14, "#ffe3b3"), 14, 330);
    text(44, 147, "№", 14, "#ffe3b3");
    fitText(text(173, 147, t("profile.player"), 14, "#ffe3b3"), 14, 170);
    fitText(text(319, 147, t("profile.stars"), 14, "#ffe3b3"), 14, 85);
    const host = this.add.container(0, 0);
    const list = this.add.container(0, 0);
    const cards = this.add.graphics();
    host.add(list);
    list.add(cards);
    const drawRow = (row: typeof rows[number], y: number, parent: Phaser.GameObjects.Container, face: Phaser.GameObjects.Graphics) => {
      face.fillStyle(row.isPlayer ? 0x285d46 : 0xffedce).fillRoundedRect(25, y - 24, 340, 48, 12);
      if (row.isPlayer) face.lineStyle(2, 0xf5cf76).strokeRoundedRect(25, y - 24, 340, 48, 12);
      const ink = row.isPlayer ? "#fff4d7" : WORKSHOP_INK;
      const name = text(105, y, row.name, 16, ink).setOrigin(0, 0.5);
      fitText(name, 16, 178);
      parent.add([
        text(44, y, String(row.rank), 16, ink),
        menuArt(this, "avatar_frame", 62, y - 17).setDisplaySize(33, 34),
        menuArt(this, avatarFrame(row.avatarIndex), 62, y - 17).setDisplaySize(33, 34),
        name,
        menuArt(this, "star", 294, y - 10).setDisplaySize(20, 20),
        text(334, y, String(row.stars), 17, ink),
      ]);
    };
    rows.forEach((row, index) => drawRow(row, 24 + index * 54, list, cards));
    if (player) drawRow(player, 686, host, panel);
    const viewportHeight = 495;
    const scroll = new ScrollArea(this, list, host, {
      x: 195, y: 158, width: 342, height: viewportHeight, contentHeight: Math.max(0, rows.length * 54 - 6),
      reduceMotion: () => reduceMotion, thumbGap: 2,
    });
    const keyboard = this.input.keyboard;
    const scrollKey = (event: KeyboardEvent) => {
      if (!this.input.enabled || (event.key !== "PageUp" && event.key !== "PageDown")) return;
      event.preventDefault();
      scroll.scrollBy(event.key === "PageUp" ? -viewportHeight : viewportHeight);
    };
    keyboard?.on("keydown", scrollKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => keyboard?.off("keydown", scrollKey));
  }
}
