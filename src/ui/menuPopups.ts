import { coinAmount, plural, t } from "../i18n";
import { fitText } from "../i18n/fitText";
import uk from "../i18n/locales/uk.json";
import Phaser from "phaser";
import type { MenuShopItem, Profile, WheelPrize } from "../meta";
import { showModal, type Popup } from "./modal";
import { audio } from "../scenes/audio/AudioBus";
import { SFX_DURATION } from "../scenes/audio/ids";
import { WIDTH, HEIGHT } from "../scenes/geometry";
import { cameraScrollAtRest } from "../scenes/renderCamera";
import { createDialogButton } from "./dialogButtons";
import { UI_FONT } from "../scenes/presentation";

export const MENU_ATLAS = "menu";
const AVATARS = ["avatar_santa", "avatar_elf", "avatar_reindeer"];

export function avatarFrame(index: number): string {
  return AVATARS[index] ?? AVATARS[0];
}

type Close = () => void;

export function showProfile(scene: Phaser.Scene, profile: Profile, close: Close): Popup {
  return showModal(scene, {
    title: t("profile.title"),
    content: {
      height: 194,
      draw(root, top) {
        const avatar = (frame: string) => scene.add.image(0, top + 35, MENU_ATLAS, frame).setScale(0.72);
        const line = (x: number, y: number, value: string, size: number, align: "left" | "center" | "right") =>
          scene.add.text(x, top + y, value, {
            fontFamily: UI_FONT, fontStyle: "bold", fontSize: size, color: "#512d26", align,
            wordWrap: { width: 290, useAdvancedWrap: true }, resolution: Math.max(2, scene.cameras.main.zoom),
          }).setOrigin(align === "left" ? 0 : align === "right" ? 1 : 0.5, 0.5);
        const stats = scene.add.graphics().fillStyle(0xf6e1bc)
          .fillRoundedRect(-146, top + 108, 292, 40, 9)
          .fillRoundedRect(-146, top + 154, 292, 40, 9);
        root.add([
          avatar("avatar_frame"), avatar(avatarFrame(profile.avatarIndex)),
          fitText(line(0, 88, profile.name === uk["profile.player"] ? t("profile.player") : profile.name, 22, "center"), 290, 15), stats,
          line(-132, 128, t("profile.cleared"), 17, "left"),
          line(132, 128, `${profile.levelsCleared}/${profile.totalLevels}`, 17, "right"),
          line(-132, 174, t("profile.stars"), 17, "left"),
          line(132, 174, String(profile.stars), 17, "right"),
        ]);
      },
    },
    actions: [{ label: t("action.close"), run: close, primary: true }],
  });
}

// MenuScene still passes display copy for purchase results until its localization pass.
const legacyShopMessage = new Map([
  [uk["shop.purchased"], "shop.purchased"], [uk["shop.insufficient"], "shop.insufficient"],
  [uk["shop.stockFull"], "shop.stockFull"], [uk["shop.unavailable"], "shop.unavailable"],
]);

export function showMenuShop(
  scene: Phaser.Scene, coins: number, lives: number, maxLives: number, stock: number,
  items: MenuShopItem[], message: string, reduceMotion: boolean,
  select: (item: MenuShopItem) => void, back: Close,
): Popup {
  const prices = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
  const camera = scene.cameras.main;
  const offset = cameraScrollAtRest(scene);
  const x = WIDTH / 2 - offset.x;
  const y = HEIGHT / 2 - offset.y;
  const panelWidth = 350;
  const panelTop = -HEIGHT / 2 + 24;
  const panelHeight = HEIGHT - 48;
  const listWidth = 324;
  const root = scene.add.container(x, y).setDepth(1000).setScrollFactor(0);
  // Phaser applies the geometry mask to a top-level container on Canvas and WebGL.
  const catalog = scene.add.container(x, y).setDepth(1001).setScrollFactor(0);
  const scrim = scene.add.rectangle(0, 0, WIDTH, HEIGHT, 0x221614, 0.73).setScrollFactor(0).setInteractive();
  const panel = scene.add.graphics().fillStyle(0xfff3db)
    .fillRoundedRect(-panelWidth / 2, panelTop, panelWidth, panelHeight, 22)
    .lineStyle(3, 0xc18045).strokeRoundedRect(-panelWidth / 2, panelTop, panelWidth, panelHeight, 22);
  root.add([scrim, panel]);

  const line = (parent: Phaser.GameObjects.Container, left: number, top: number, value: string,
    size: number, width: number, color = "#512d26") => {
    const label = scene.add.text(left, top, value, {
      fontFamily: UI_FONT, fontStyle: "bold", fontSize: size, color,
      resolution: camera.zoom, wordWrap: { width, useAdvancedWrap: true },
    });
    parent.add(label);
    return label;
  };
  fitText(line(root, -156, panelTop + 18, t("shop.title"), 28, 230), 230, 20);
  const balance = line(root, -156, panelTop + 59,
    t("shop.summary", { coins: coinAmount(coins), lives, max: maxLives, stock }), 16, 310);
  const status = line(root, -156, balance.y + balance.height + 6, message ? t(legacyShopMessage.get(message) ?? message) : t("shop.mock"), 14, 310);
  const top = status.y + status.height + 9;
  const viewportHeight = panelTop + panelHeight - 15 - top;
  const viewport = scene.add.zone(0, top + viewportHeight / 2, listWidth, viewportHeight)
    .setScrollFactor(0).setInteractive();
  const thumb = scene.add.graphics();
  root.add([viewport, thumb]);
  const clip = scene.make.graphics({ x, y }, false).setScrollFactor(0)
    .fillStyle(0xffffff).fillRect(-listWidth / 2, top, listWidth, viewportHeight);
  catalog.setMask(clip.createGeometryMask());

  const previousTopOnly = scene.input.topOnly;
  scene.input.setTopOnly(true);
  const buttons: { paint: (focused: boolean) => void; run: Close; center?: number; height?: number }[] = [];
  let focused = 0;
  let scroll = 0;
  let nextY = 6;
  let closed = false;
  let shine: Phaser.Tweens.Tween | undefined;
  let sparks: Phaser.GameObjects.Particles.ParticleEmitter | undefined;
  let gesture: { id: number; y: number; startScroll: number | undefined; index?: number; moved: boolean } | undefined;

  function scrollTo(value: number) {
    const maxScroll = Math.max(0, nextY - viewportHeight);
    scroll = Phaser.Math.Clamp(value, 0, maxScroll);
    catalog.y = y + top - scroll;
    thumb.clear();
    if (maxScroll > 0) {
      const height = Math.max(24, viewportHeight ** 2 / nextY);
      thumb.fillStyle(0xc18045).fillRoundedRect(listWidth / 2 + 3,
        top + (viewportHeight - height) * scroll / maxScroll, 4, height, 2);
    }
  }

  function focus(index: number) {
    buttons[focused]?.paint(false);
    focused = index;
    buttons[focused].paint(true);
  }

  function activate(index: number) {
    if (closed) return;
    const { run } = buttons[index];
    audio.play("ui_tap");
    audio.play("modal_close");
    close();
    run();
  }

  function bindPointer(hit: Phaser.GameObjects.Zone | Phaser.GameObjects.Rectangle, index?: number, scrollable = false) {
    const drag = (pointer: Phaser.Input.Pointer) => {
      if (gesture?.id !== pointer.id || !pointer.primaryDown) return;
      const delta = (gesture.y - pointer.y) / camera.zoomY;
      if (Math.abs(delta) >= 6) gesture.moved = true;
      if (gesture.moved && gesture.startScroll !== undefined) scrollTo(gesture.startScroll + delta);
    };
    const stop = (_pointer: Phaser.Input.Pointer, _x: number, _y: number, event: Phaser.Types.Input.EventData) =>
      event.stopPropagation();
    hit.on("pointerdown", (pointer: Phaser.Input.Pointer, x: number, y: number, event: Phaser.Types.Input.EventData) => {
      stop(pointer, x, y, event);
      if (!pointer.wasTouch && pointer.button !== 0) return;
      gesture = { id: pointer.id, y: pointer.y, startScroll: scrollable ? scroll : undefined, index, moved: false };
      if (index !== undefined) focus(index);
    });
    hit.on("pointermove", (pointer: Phaser.Input.Pointer, x: number, y: number, event: Phaser.Types.Input.EventData) => {
      stop(pointer, x, y, event);
      drag(pointer);
    });
    hit.on("pointerup", (pointer: Phaser.Input.Pointer, x: number, y: number, event: Phaser.Types.Input.EventData) => {
      stop(pointer, x, y, event);
      if (gesture?.id !== pointer.id) return;
      const tapped = !gesture.moved && gesture.index === index && Math.abs(gesture.y - pointer.y) / camera.zoomY < 6;
      gesture = undefined;
      if (tapped && index !== undefined && !pointer.wasCanceled) activate(index);
    });
    hit.on("wheel", (_pointer: Phaser.Input.Pointer, _dx: number, dy: number, _dz: number,
      event: Phaser.Types.Input.EventData) => {
      event.stopPropagation();
      if (scrollable) scrollTo(scroll + dy / camera.zoomY);
    });
  }

  const atlas = scene.textures.exists(MENU_ATLAS) ? scene.textures.get(MENU_ATLAS) : undefined;
  const packItems = items.filter(item => item.coins > 0 && item.id !== "starter").sort((a, b) => a.coins - b.coins);
  const featured = packItems.filter(item => (item.priceUsdCents ?? 0) > 0)
    .sort((a, b) => b.coins * a.priceUsdCents! - a.coins * b.priceUsdCents!)[0];
  const pack = (item: MenuShopItem, pile: number, order: number) => {
    const best = item === featured;
    const starter = item.id === "starter";
    const width = best ? 318 : pile && !starter ? 282 + order * 10 : 308;
    const full = item.id === "lives" && lives >= maxLives;
    const disabled = item.purchased || full;
    const left = -width / 2;
    const card = scene.add.container(0, nextY);
    catalog.add(card);
    const face = scene.add.graphics();
    card.add(face);
    const buttonWidth = item.costCoins === null ? 118 : 134;
    const buttonRoot = scene.add.container(width / 2 - buttonWidth / 2 - 12, 0);
    card.add(buttonRoot);
    const price = item.priceUsdCents === null ? coinAmount(item.costCoins ?? 0) :
      prices.format(item.priceUsdCents / 100);
    const button = createDialogButton(scene, buttonRoot, buttonWidth, buttons.length, {
      label: price, tone: disabled ? "neutral" : "positive",
    });
    const hitHeight = Math.max(button.height, Math.ceil(48 * scene.scale.displayScale.y / camera.zoomY));
    buttonRoot.setScale(1, hitHeight / button.height);

    const height = hitHeight + (best ? 94 : starter ? 74 : pile ? 18 + 8 * order : 28);
    buttonRoot.y = best ? height - hitHeight / 2 - 14 : height / 2;
    face.fillStyle(best ? 0xffeac0 : 0xfff8e9).fillRoundedRect(left, 0, width, height, 17);
    if (best) face.lineStyle(9, 0xffcf56, 0.28).strokeRoundedRect(left, 0, width, height, 17);
    face.lineStyle(best ? 3 : 1, best ? 0xb77a20 : 0xd9b88b).strokeRoundedRect(left, 0, width, height, 17);

    if (best) {
      face.fillStyle(0x925121).fillRoundedRect(left + 12, 10, 125, 24, 5)
        .fillTriangle(left + 133, 10, left + 148, 22, left + 133, 34);
      line(card, left + 21, 14, t("shop.best"), 14, 124, "#fff6db");
    }
    if (best && item.bonusPercent) {
      face.fillStyle(0xffd77b).fillRoundedRect(left + 12, height - 47, 165, 25, 8);
      line(card, left + 20, height - 42, t("shop.bonus", { percent: item.bonusPercent }), 14, 155);
    }

    if (pile && atlas?.has("coin")) {
      const coinX = best ? width / 2 - 68 : left + (starter ? 28 : 42);
      const coinY = best ? 52 : starter ? 31 : height / 2;
      const offsets = [[0, 0], [-13, 9], [13, 9], [1, 15]];
      for (const [dx, dy] of offsets.slice(0, pile)) {
        const size = best ? 37 : starter ? 24 : 28 + order * 2;
        card.add(scene.add.image(coinX + dx, coinY + dy - (pile > 1 ? 6 : 0), MENU_ATLAS, "coin")
          .setDisplaySize(size, size));
      }
      if (best && !reduceMotion && atlas.has("star")) {
        const glint = scene.add.image(coinX + 19, coinY - 14, MENU_ATLAS, "star").setDisplaySize(16, 16).setAlpha(0.2);
        sparks = scene.add.particles(0, 0, MENU_ATLAS, {
          frame: "star", emitting: false, reserve: 8, maxAliveParticles: 8,
          speed: { min: 12, max: 37 }, lifespan: 460, scale: { start: 0.11, end: 0 },
          alpha: { start: 0.65, end: 0 }, blendMode: "ADD",
        });
        const emitter = sparks;
        card.add([emitter, glint]);
        shine = scene.tweens.add({
          targets: glint, alpha: 0.85, duration: 850, yoyo: true, repeat: -1, repeatDelay: 1350, ease: "Sine.InOut",
          onYoyo: () => {
            if (!scene.time.paused && scroll < card.y + height) emitter.explode(3, glint.x, glint.y);
          },
        });
      }
    }

    const titleX = left + (best || !pile ? 14 : starter ? 46 : 79);
    const titleWidth = best ? 195 : width / 2 - buttonWidth - 18 - titleX;
    const title = line(card, titleX, best ? 47 : starter ? 16 : 0,
      !starter && pile ? coinAmount(item.coins) : item.label,
      best ? 30 : 16, titleWidth);
    fitText(title, titleWidth, 12);
    if (!best && !starter) title.y = (height - title.height) / 2 - (disabled ? 9 : 0);
    if (!best && item.bonusPercent) {
      title.y -= 9;
      line(card, titleX, title.y + title.height + 2, `+${item.bonusPercent}%`, 13, titleWidth);
    }
    if (starter) {
      const detail = [coinAmount(item.coins), item.refillLives ? t("shop.fullLives") : "",
        item.timeStock ? t("shop.timeStock", { count: item.timeStock }) : ""].filter(Boolean).join(" · ");
      line(card, left + 14, height - 42, detail, 13, 154);
    }
    if (disabled) line(card, titleX, title.y + title.height + 2, item.purchased ? t("shop.owned") : t("shop.livesFull"), 13, 150);

    if (!disabled) {
      const index = buttons.length;
      const center = nextY + buttonRoot.y;
      buttons.push({ paint: active => button.paint(true, active), run: () => select(item), center, height: hitHeight });
      button.hit.setInteractive(new Phaser.Geom.Rectangle(0, 0, buttonWidth, button.height), (bounds, x, y) => {
        const visibleY = center + (y - button.height / 2) * buttonRoot.scaleY - scroll;
        return visibleY >= 0 && visibleY < viewportHeight && Phaser.Geom.Rectangle.Contains(bounds, x, y);
      });
      button.hit.input!.cursor = "pointer";
      bindPointer(button.hit, index, true);
    }
    button.paint(!disabled, false);
    nextY += height + 10;
  };

  if (featured) pack(featured, packItems.indexOf(featured) + 1, 0);
  packItems.filter(item => item !== featured).forEach(item => {
    const rank = packItems.indexOf(item);
    pack(item, rank + 1, rank);
  });
  const starter = items.find(item => item.id === "starter");
  if (starter) pack(starter, 1, 0);
  const boosts = items.filter(item => item.costCoins !== null);
  if (boosts.length) {
    line(catalog, -154, nextY + 4, t("shop.boosts"), 19, 270);
    nextY += 33;
    for (const item of boosts) pack(item, 0, 0);
  }
  const noAds = items.find(item => item.id === "noAds");
  if (noAds) pack(noAds, 0, 0);

  const closeWidth = Math.max(44, Math.ceil(44 * scene.scale.displayScale.x / camera.zoomX));
  const corner = scene.add.container(panelWidth / 2 - 11 - closeWidth / 2, panelTop + 12);
  root.add(corner);
  const dismiss = createDialogButton(scene, corner, closeWidth, 0, { label: "×", tone: "negative" }, "close");
  corner.y += dismiss.height / 2;
  dismiss.hit.setInteractive({ useHandCursor: true });
  bindPointer(dismiss.hit, buttons.length);
  buttons.push({ paint: active => dismiss.paint(true, active), run: back });
  dismiss.paint(true, false);
  bindPointer(viewport, undefined, true);
  bindPointer(scrim);
  scrollTo(0);
  focus(0);

  const keydown = (event: KeyboardEvent) => {
    if (!scene.input.enabled) return;
    if (event.key === "Tab") {
      event.preventDefault();
      focus((focused + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length);
      const { center, height } = buttons[focused];
      if (center !== undefined && height !== undefined) {
        scrollTo(Phaser.Math.Clamp(scroll, center + height / 2 - viewportHeight, center - height / 2));
      }
    } else if (["Escape", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      if (!event.repeat) activate(event.key === "Escape" ? buttons.length - 1 : focused);
    }
  };
  const keyboard = scene.input.keyboard;
  const pauseSparks = () => { shine?.pause(); sparks?.pause(); };
  const resumeSparks = () => { shine?.resume(); sparks?.resume(); };
  keyboard?.on("keydown", keydown);
  scene.game.events.on(Phaser.Core.Events.HIDDEN, pauseSparks).on(Phaser.Core.Events.VISIBLE, resumeSparks);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, close);
  scene.events.once(Phaser.Scenes.Events.DESTROY, close);
  audio.play("modal_open");

  function close() {
    if (closed) return;
    closed = true;
    keyboard?.off("keydown", keydown);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, close).off(Phaser.Scenes.Events.DESTROY, close);
    scene.game.events.off(Phaser.Core.Events.HIDDEN, pauseSparks).off(Phaser.Core.Events.VISIBLE, resumeSparks);
    scene.input.setTopOnly(previousTopOnly);
    shine?.remove();
    catalog.clearMask(true);
    clip.destroy();
    catalog.destroy();
    root.destroy();
  }

  return { close };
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
    title: t("wheel.title"),
    body: options.spinsLeft > 0 ? t("wheel.available") : t("wheel.exhausted"),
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
            fontFamily: UI_FONT, fontSize: 16, fontStyle: "bold",
            color: "#fff8dd", resolution: scene.cameras.main.zoom,
          }).setOrigin(0.5);
          const backing = scene.add.graphics().fillStyle(0x432722)
            .fillRoundedRect(x - quantity.width / 2 - 5, labelY - 10, quantity.width + 10, 20, 6);
          disc.add([backing, quantity]);
        });
        result = scene.add.text(0, top + 298, options.spinsLeft > 0 ? t("wheel.prizes") : "", {
          fontFamily: UI_FONT, fontSize: 17, fontStyle: "bold", color: "#512d26", resolution: scene.cameras.main.zoom,
        }).setOrigin(0.5);
        fitText(result, 282, 12);
        root.add([disc, scene.add.image(0, y - 136, MENU_ATLAS, "wheel_pointer").setScale(0.5), result]);
      },
    },
    actions: [
      { label: t("wheel.spin"), primary: true, disabled: options.spinsLeft === 0, staysOpen: true, run: () => {
        const spin = options.spin();
        popup.disableAction(0);
        popup.setBody(t("wheel.exhausted"));
        if (!spin) {
          result.setText(t("wheel.unavailable"));
          return;
        }
        const angle = -360 * spin.index / options.prizes.length;
        const prize = options.prizes[spin.index];
        const finish = () => {
          tween = undefined;
          options.finish();
          const award = prize.coins ? `+${coinAmount(prize.coins)}` :
            spin.livesAdded ? `+${plural("amount.lives", spin.livesAdded)}` : t("wheel.livesFull");
          fitText(result.setText(t("wheel.award", { award })), 282, 12);
          audio.play("wheel_prize");
          if (spin.livesAdded > 0) scene.time.delayedCall(SFX_DURATION.wheel_prize, () => audio.play("life_refilled"));
        };
        if (options.reduceMotion) {
          disc.setAngle(angle);
          finish();
        } else {
          result.setText(t("wheel.spinning"));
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
      { label: t("action.close"), run: options.close, tone: "negative" },
    ],
  });
  popup.cleanup.push(() => {
    tween?.remove();
    options.finish();
  });
  return popup;
}
