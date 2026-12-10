import { backgroundForLevel, LEVEL_THEMES, type LevelBackground } from "./levelBackground";
import { coinAmount, t } from "../i18n";
import { fitText } from "../i18n/fitText";
import Phaser from "phaser";
import { audio } from "./audio/AudioBus";
import { BumpGate } from "./audio/bumpGate";
import { SFX_DURATION } from "./audio/ids";
import type { Board, ReachablePlacement } from "../core/board";
import { forcedLevelBackground, startLevelTiming } from "../cheats";
import { playLevel } from "./playLevel";
import { starsForClear } from "../core/stars";
import { GameEvent, GameStatus, type Game, type GameState, type GiftDef, type GiftColor, type GiftRemoval, type LevelData, type Move, type MoveResult } from "../shared/types";
import { GIFT_SCALE } from "./giftTexture";
import { AxisParcel, type Parcel } from "./axisArrows";
import { BoardView, CELL, CONVEYOR_FAREWELL_MS } from "./boardView";
import { isColorDone } from "./colorProgress";
import { SmoothDrag } from "./smoothDrag";
import { reachableExitIds } from "./exitHighlight";
import { HEIGHT, TIME_COST, TIME_GRANT, WIDTH, outward } from "./geometry";
import { cameraScrollAtRest } from "./renderCamera";
import { scenePorts, type Popup, type ScenePorts } from "./ports";
import { BOOSTER_KINDS, type MenuClearReward } from "../meta";
import { BoosterBar, boosterBoardBottom, preloadBoosterAtlas } from "./boosters";
import { color, frameFor, label, palette, sprite } from "./presentation";
import { addWorkshopBackdrop, addWorkshopSnow, addWorkshopTree, LEVEL_BACKDROPS } from "./background";
import { gameTrimTexture, workshopButton } from "./workshopControls";
import { DialogFlow, watchScene } from "./sceneFlow";
import { isLastSecondWin } from "./lastSecondWin";
import { showLoadingPanel } from "./loadingPanel";

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;
type Text = Phaser.GameObjects.Text;

interface Attempt {
  id: number;
  metaId: number;
  ports: ScenePorts;
  game: Game;
  deliveries: Map<number, number>;
  level: LevelData;
  board: BoardView;
  rules: Board;
  // Gift IDs are cached for the current board version. Clear on any board change.
  reachability: Map<number, { placements: ReachablePlacement[]; exitIds: ReadonlySet<number> }>;
  dialogs: DialogFlow;
  timer: Text;
  timerSlot: Phaser.GameObjects.Image;
  timerTrack: Phaser.GameObjects.Rectangle;
  timerFill: Phaser.GameObjects.Rectangle;
  urgent: boolean;
  timerWarning: Text;
  timerRelief: Phaser.GameObjects.Image;
  reduceMotion: boolean;
  balance: Text;
  rewardCoin: Phaser.GameObjects.Image;
  feedback: Text;
  flash: Phaser.GameObjects.Rectangle;
  delivery?: Emitter;
  snow?: Emitter;
  celebrate?: Emitter;
  snowfall?: Emitter;
  bump: Phaser.Tweens.Tween;
  bumpGate: BumpGate;
  bumpRequested: boolean;
  bumpSounded: boolean;
  timed: boolean;
  status: GameStatus;
  seconds: number;
  timeLeft: number;
  hidden: boolean;
  boosters?: BoosterBar;
  boostersEnabled: boolean;
  leaving: boolean;
  animating: boolean;
  terminal?: GameStatus;
  lastTick: number;
  tutorial?: Popup;
  reward?: MenuClearReward;
  timeButton?: Text;
  timeUsed?: boolean;
  feedbackTimer?: Phaser.Time.TimerEvent;
}

interface Drag {
  pointerId: number;
  giftId: number;
  image: Parcel;
  pointerX: number;
  pointerY: number;
  startX: number;
  startY: number;
  motion: SmoothDrag;
}

const SNAP_MS = 80;
const availableBackdrops = Object.keys(import.meta.glob("/public/assets/level_bg_*.png"));
// Booster levels reserve 46 live particles for their three FX pools.
const PARTICLES = { ambient: 54, delivery: 26, sack: 24, win: 96, boosterAmbient: 30, boosterWin: 74 };

export class GameScene extends Phaser.Scene {
  private attempt?: Attempt;
  private drag?: Drag;
  private background: LevelBackground = "warm";
  private levelId = 1;
  private moveX = 0;
  private moveY = 0;
  private finishTiming?: () => void;

  constructor() { super("Game"); }

  init(data: { levelId?: number } = {}): void {
    this.levelId = data.levelId ?? 1;
    this.background = forcedLevelBackground() ?? backgroundForLevel(this.levelId);
    this.finishTiming = startLevelTiming(this.levelId);
  }

  preload(): void {
    preloadBoosterAtlas(this, this.levelId, scenePorts().meta.state().boostersUnlocked);
    const key = LEVEL_BACKDROPS[this.background];
    if (!this.textures.exists(key) && availableBackdrops.includes(`/public/assets/${key}.png`)) {
      this.load.image(key, `${import.meta.env.BASE_URL}assets/${key}.png`);
    }
    showLoadingPanel(this);
  }

  create(): void {
    const id = this.levelId;
    const ports = scenePorts();
    const previouslyUnlocked = ports.meta.state().boostersUnlocked;
    const metaId = ports.meta.beginAttempt(id);
    if (metaId === null) {
      this.finishTiming = undefined;
      this.scene.start("Menu", {});
      return;
    }
    const { level, rules } = playLevel(id);
    const game = ports.createGame(level);
    const save = ports.meta.state();
    const { music, sfx, reduceMotion } = save.settings;
    audio.setSettings(music, sfx);
    audio.setMusic("game_loop");

    if (!this.textures.exists(LEVEL_BACKDROPS[this.background])) this.background = "warm";
    const theme = LEVEL_THEMES[this.background];
    addWorkshopBackdrop(this, LEVEL_BACKDROPS[this.background]);
    const density = Math.ceil(this.cameras.main.zoom);
    this.add.image(11, 62, gameTrimTexture(this, "header", this.background)).setOrigin(0).setScale(1 / density);
    fitText(label(this, 67, 91, t("game.level", { level: id }), 19, theme.ink).setStroke(theme.stroke, 3), 94, 13);
    const timerSlot = this.add.image(112, 67, gameTrimTexture(this, "timer", this.background)).setOrigin(0).setScale(1 / density);
    const timerTrack = this.add.rectangle(124, 104, 72, 2, theme.timerTrack).setOrigin(0).setVisible(level.timeLimit > 0);
    const timerFill = this.add.rectangle(124, 104, 72, 2, theme.timerFill).setOrigin(0).setVisible(level.timeLimit > 0);
    const timer = label(this, 166, 88, "", 22, theme.ink).setStroke(theme.stroke, 3).setFontFamily("monospace");
    const timerWarning = label(this, 126, 88, "!", 16, "#fff4db").setVisible(false);
    const timerRelief = sprite(this, "star", timerWarning.x, timerWarning.y).setDisplaySize(14, 14).setVisible(false);
    const board = new BoardView(this, level, this.background, reduceMotion, boosterBoardBottom(save.boostersUnlocked));
    const mascot = ["santa", "reindeer", "snowman"][(id - 1) % 3];
    addWorkshopTree(this);
    sprite(this, mascot, 345, 85).setDisplaySize(69, 69).setDepth(-1);
    const coinX = level.timeLimit > 0 ? 92 : WIDTH / 2;
    this.add.image(coinX - 58, 750, gameTrimTexture(this, "wallet", this.background)).setOrigin(0).setScale(1 / density);
    sprite(this, "coin", coinX - 28, 774).setDisplaySize(26, 26);
    const balance = label(this, coinX + 10, 774, String(save.coins), 20, theme.ink).setStroke(theme.stroke, 3);
    const rewardCoin = sprite(this, "coin", coinX - 28, 774).setDisplaySize(30, 30).setVisible(false);
    const feedback = label(this, WIDTH / 2, 823, "", 16, theme.feedback).setStroke(theme.stroke, 3);
    const { x: scrollX, y: scrollY } = cameraScrollAtRest(this);
    const flash = this.add.rectangle(WIDTH / 2 - scrollX, HEIGHT / 2 - scrollY, WIDTH, HEIGHT, 0xffe8a8)
      .setAlpha(0).setScrollFactor(0);
    const bump = this.tweens.add({
      targets: this.cameras.main, scrollX: { from: scrollX, to: scrollX + 1.8 }, duration: 26,
      yoyo: true, repeat: 1, ease: "Sine.easeInOut", paused: true, persist: true,
    });

    const attempt: Attempt = {
      id, metaId, ports, game, deliveries: new Map(), level, board, rules, reachability: new Map(),
      dialogs: new DialogFlow(() => {
        if (this.attempt !== attempt) return;
        attempt.lastTick = performance.now();
        attempt.boosters?.suspend(attempt.hidden, attempt.dialogs.busy);
        board.setEntrancePaused(attempt.dialogs.busy || attempt.status !== GameStatus.Playing);
      }),
      timer, timerSlot, timerTrack, timerFill, urgent: false, timerWarning, timerRelief, reduceMotion,
      balance, rewardCoin, feedback, flash, bump, bumpGate: new BumpGate(), timed: level.timeLimit > 0,
      bumpRequested: false, bumpSounded: false, boostersEnabled: BOOSTER_KINDS.some(kind => save.boostersUnlocked[kind]),
      status: GameStatus.Playing, seconds: -1, timeLeft: 0, hidden: false, leaving: false, animating: false, lastTick: 0,
    };
    this.attempt = attempt;
    workshopButton(this, 288, 91, 42, 42, "", {
      icon: "pause", style: "red", colors: theme.pause, iconColor: theme.pauseIcon, run: () => this.pause(attempt),
    });
    if (attempt.timed) {
      const stock = save.timeStock;
      attempt.timeButton = workshopButton(this, 252, 774, 170, 46,
        stock ? t("game.time.stock", { stock }) : t("game.time.cost", { cost: coinAmount(TIME_COST) }), {
          fontSize: 17, colors: theme.hud, ink: theme.ink, stroke: theme.stroke, run: () => this.buyTime(attempt),
        });
    }

    attempt.boosters = new BoosterBar(this, ports.meta, {
      board, timer, timerSlot, timed: attempt.timed, reduceMotion,
      canUse: () => this.ready(attempt) && !this.drag,
      settleTime: () => { this.tickTimer(attempt, true); return this.ready(attempt) && !this.drag; },
      resumeClock: () => { attempt.lastTick = performance.now(); },
      state: () => game.state(),
      remove: ids => {
        attempt.animating = true;
        const result = game.removeGifts(ids);
        if (result.giftIds.length) {
          attempt.reachability.clear();
          board.highlightMouths();
        }
        return result;
      },
      finish: (result, colors) => this.finishBooster(attempt, result, colors),
    }, save.boostersUnlocked, BOOSTER_KINDS.some(kind => save.boostersUnlocked[kind] && !previouslyUnlocked[kind]));

    const initial = game.state();
    for (const gift of initial.gifts) if (!gift.delivered) this.addGift(attempt, gift);
    this.renderState(attempt, initial);
    if (id === 1 && initial.moves === 0 && initial.status === GameStatus.Playing) {
      const firstGift = initial.gifts.reduce((rightmost, gift) => gift.x > rightmost.x ? gift : rightmost);
      attempt.tutorial = ports.ui.showTutorial(this, t("game.tutorial"),
        () => board.tutorialAnchor(firstGift), palette(this).giftColors[firstGift.color]);
    }

    game.on(GameEvent.MoveApplied, payload => {
      if (this.attempt !== attempt) return;
      const result = payload as MoveResult;
      if (!result.blocked) attempt.reachability.clear();
      if (result.exitId === -1) this.animateMove(attempt, result);
    });
    game.on(GameEvent.Delivered, payload => {
      if (this.attempt !== attempt) return;
      const result = payload as MoveResult;
      // The delivery event identifies the exit used, including when two exits share a colour.
      const delivered = (attempt.deliveries.get(result.exitId) ?? 0) + 1;
      attempt.deliveries.set(result.exitId, delivered);
      this.animateMove(attempt, result, delivered);
    });
    game.on(GameEvent.StateChanged, payload => {
      if (this.attempt === attempt) this.renderState(attempt, payload as GameState);
    });
    game.on(GameEvent.LevelWon, () => this.queueTerminal(attempt, GameStatus.Won));
    game.on(GameEvent.LevelLost, () => this.queueTerminal(attempt, GameStatus.Lost));

    const { POINTER_MOVE, POINTER_UP, POINTER_UP_OUTSIDE } = Phaser.Input.Events;
    this.input.on(POINTER_MOVE, this.dragMove, this);
    this.input.on(POINTER_UP, this.releaseDrag, this);
    this.input.on(POINTER_UP_OUTSIDE, this.releaseDrag, this);
    watchScene(this, hidden => {
      if (hidden && attempt.lastTick > 0 && !attempt.hidden && !attempt.dialogs.busy) this.tickTimer(attempt, true);
      attempt.hidden = hidden;
      attempt.lastTick = performance.now();
      this.clearDrag();
      attempt.boosters?.suspend(hidden, attempt.dialogs.busy);
      for (const emitter of [attempt.delivery, attempt.snow, attempt.celebrate, attempt.snowfall]) {
        if (hidden) emitter?.pause();
        else emitter?.resume();
      }
    }, () => {
      this.clearDrag();
      board.layout();
    });
    const afterFirstRender = () => {
      this.finishTiming?.();
      this.finishTiming = undefined;
      this.time.delayedCall(0, () => {
        attempt.snowfall = addWorkshopSnow(this, attempt.boostersEnabled ? PARTICLES.boosterAmbient : PARTICLES.ambient, this.background);
        if (!reduceMotion) this.tweens.add({
          targets: attempt.snowfall.setAlpha(0),
          alpha: 1, duration: 110, ease: "Sine.Out",
        });
      });
    };
    this.events.once(Phaser.Scenes.Events.RENDER, afterFirstRender);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off(Phaser.Scenes.Events.RENDER, afterFirstRender);
      this.finishTiming = undefined;
      this.attempt = undefined;
      this.drag = undefined;
      this.input.off(POINTER_MOVE, this.dragMove, this);
      this.input.off(POINTER_UP, this.releaseDrag, this);
      this.input.off(POINTER_UP_OUTSIDE, this.releaseDrag, this);
      attempt.dialogs.close();
      attempt.tutorial?.close();
    });
    audio.play("level_start");
    if (initial.status === GameStatus.Won || initial.status === GameStatus.Lost) {
      this.queueTerminal(attempt, initial.status);
    }
  }

  update(): void {
    const attempt = this.attempt;
    if (!attempt || attempt.hidden || attempt.leaving || attempt.dialogs.busy || attempt.status !== GameStatus.Playing) return;
    if (attempt.bumpRequested) {
      attempt.bumpRequested = false;
      attempt.bump.restart();
    }
    if (attempt.timed) this.tickTimer(attempt, false);
  }

  private tickTimer(attempt: Attempt, flush: boolean): void {
    if (!attempt.timed || attempt.boosters?.frozen || attempt.status !== GameStatus.Playing) return;
    const now = performance.now();
    const elapsed = (now - attempt.lastTick) / 1000;
    // Core publishes a detached board snapshot on tick. Update at HUD boundaries
    // and settle the exact elapsed time before a command or suspension.
    if (!flush && Math.ceil(attempt.timeLeft - elapsed) === attempt.seconds) return;
    attempt.lastTick = now;
    attempt.game.tick(elapsed);
  }

  private renderState(attempt: Attempt, state: GameState): void {
    if (attempt.status !== state.status) {
      attempt.board.setEntrancePaused(attempt.dialogs.busy || state.status !== GameStatus.Playing);
    }
    attempt.status = state.status;
    attempt.timeLeft = state.timeLeft;
    const seconds = Math.ceil(state.timeLeft);
    if (seconds !== attempt.seconds) {
      if (attempt.timed && state.status === GameStatus.Playing &&
          seconds >= 1 && seconds <= 10 && seconds < attempt.seconds) {
        audio.play("timer_warning", seconds <= 3 ? "urgent" : undefined);
      }
      attempt.seconds = seconds;
      const urgent = attempt.timed && seconds <= 10;
      attempt.timer.setText(attempt.timed ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : "∞");
      if (urgent !== attempt.urgent) {
        const theme = LEVEL_THEMES[this.background];
        attempt.urgent = urgent;
        attempt.timer.setColor(urgent ? "#fff4db" : theme.ink).setStroke(urgent ? "#542029" : theme.stroke, 3);
        attempt.timerWarning.setVisible(urgent);
        attempt.timerSlot.setTexture(gameTrimTexture(this, urgent ? "urgent" : "timer", this.background));
        attempt.timerTrack.setFillStyle(urgent ? 0x611d26 : theme.timerTrack);
        attempt.timerFill.setFillStyle(urgent ? 0xfff4db : theme.timerFill);
      }
      if (attempt.timed) attempt.timerFill.setDisplaySize(72 * Math.min(1, seconds / attempt.level.timeLimit), 2);
    }
  }

  private ready(attempt: Attempt): boolean {
    return this.attempt === attempt && !attempt.hidden && !attempt.leaving && !attempt.animating && !attempt.dialogs.busy
      && attempt.status === GameStatus.Playing;
  }

  private reachabilityFor(attempt: Attempt, giftId: number, state?: GameState) {
    const cached = attempt.reachability.get(giftId);
    if (cached) return cached;
    const placements = attempt.rules.reachable(state ?? attempt.game.state(), giftId);
    const reachability = { placements, exitIds: reachableExitIds(placements) };
    attempt.reachability.set(giftId, reachability);
    return reachability;
  }

  private addGift(attempt: Attempt, gift: GiftDef): Parcel {
    const giftImage = attempt.board.addGift(gift, (pointer, selected) => {
      if (!this.ready(attempt) || this.drag || !pointer.primaryDown || attempt.boosters?.pickGift(selected.id)) return;
      const state = attempt.game.state();
      const current = state.gifts.find(candidate => candidate.id === selected.id);
      const image = attempt.board.gifts.get(selected.id);
      if (!current || current.delivered || !image) return;
      const { placements, exitIds } = this.reachabilityFor(attempt, current.id, state);
      if (!placements.length) return;
      this.drag = {
        pointerId: pointer.id, giftId: current.id, image, pointerX: pointer.x, pointerY: pointer.y,
        startX: image.x, startY: image.y,
        motion: new SmoothDrag(placements, current.axis, {
          grid: attempt.level.grid, gift: current, gifts: state.gifts,
        }),
      };
      attempt.bumpSounded = false;
      audio.play("gift_pick_up");
      attempt.board.highlight(current, exitIds);
      this.tweens.killTweensOf(image);
      if (!(image instanceof AxisParcel)) image.setScale(1.025 * GIFT_SCALE);
    });
    const hover = (pointer: Phaser.Input.Pointer) => {
      if (!pointer.wasTouch && !pointer.primaryDown && !this.drag && this.ready(attempt)) {
        attempt.board.highlightMouths(this.reachabilityFor(attempt, gift.id).exitIds);
      }
    };
    const face = giftImage instanceof AxisParcel ? giftImage.face : giftImage;
    face.on("pointerover", hover);
    face.on("pointermove", hover);
    face.on("pointerout", (pointer: Phaser.Input.Pointer) => {
      if (!pointer.wasTouch && !this.drag) attempt.board.highlightMouths();
    });
    return giftImage;
  }

  private clearDrag(): void {
    const drag = this.drag;
    if (!drag) {
      this.attempt?.board.highlightMouths();
      return;
    }
    this.drag = undefined;
    if (this.attempt) {
      this.attempt.bumpGate.endContact();
      this.attempt.bumpRequested = false;
      this.attempt.board.highlight();
    }
    this.tweens.killTweensOf(drag.image);
    drag.image.setPosition(drag.startX, drag.startY).setScale(GIFT_SCALE);
  }

  private dragMove(pointer: Phaser.Input.Pointer): void {
    const attempt = this.attempt;
    const drag = this.drag;
    if (!attempt || !drag || drag.pointerId !== pointer.id) return;
    if (!pointer.primaryDown || !this.ready(attempt)) { this.clearDrag(); return; }
    if (this.trackDrag(attempt, drag, pointer)) this.finishDrag(attempt, drag);
  }

  private trackDrag(attempt: Attempt, drag: Drag, pointer: Phaser.Input.Pointer): boolean {
    const { motion } = drag;
    const { start } = motion;
    const scale = attempt.board.layer.scaleX * CELL;
    const wasBlocked = motion.blocked;
    const cellX = Math.round(motion.x);
    const cellY = Math.round(motion.y);
    // Convert backbuffer deltas to board cells without letting the camera bump move the drag.
    const { zoomX, zoomY } = this.cameras.main;
    const crossedOutward = motion.aim(start.x + (pointer.x - drag.pointerX) / (scale * zoomX),
      start.y + (pointer.y - drag.pointerY) / (scale * zoomY));
    attempt.board.moveSelection(drag.startX + (motion.x - start.x) * CELL, drag.startY + (motion.y - start.y) * CELL);
    if (cellX !== Math.round(motion.x) || cellY !== Math.round(motion.y)) {
      audio.play("cell_tick");
    }
    if (motion.blocked && !wasBlocked) {
      attempt.bumpRequested = true;
      // A rejected command from this contact must respect the preview's gate.
      attempt.bumpSounded = true;
    }
    if (attempt.bumpGate.shouldPlay(performance.now(), motion.blockerKey)) audio.play("gift_blocked", "drag_bump");
    return crossedOutward;
  }

  private releaseDrag(pointer: Phaser.Input.Pointer): void {
    const attempt = this.attempt;
    const drag = this.drag;
    if (!attempt || !drag || drag.pointerId !== pointer.id || pointer.primaryDown) return;
    if (pointer.wasCanceled || !this.ready(attempt)) { this.clearDrag(); return; }
    this.trackDrag(attempt, drag, pointer);
    this.finishDrag(attempt, drag);
  }

  private finishDrag(attempt: Attempt, drag: Drag): void {
    this.tickTimer(attempt, true);
    if (!this.ready(attempt)) return;
    const { motion, image } = drag;
    const { exit } = motion;
    const target = motion.snap();
    this.drag = undefined;
    attempt.bumpGate.endContact();
    attempt.board.highlight();
    if (target === motion.start && !exit) {
      image.setScale(GIFT_SCALE);
      if (image.x === drag.startX && image.y === drag.startY) return;
      attempt.animating = true;
      this.tweens.add({
        targets: image, x: drag.startX, y: drag.startY, duration: SNAP_MS,
        ease: "Cubic.easeOut", onComplete: () => this.movementDone(attempt),
      });
      return;
    }
    const move: Move = { giftId: drag.giftId, to: { x: target.x, y: target.y } };
    this.moveX = 0;
    this.moveY = 0;
    if (exit) {
      move.deliver = true;
      move.dx = this.moveX = outward[exit.side].x;
      move.dy = this.moveY = outward[exit.side].y;
    }
    attempt.bumpSounded &&= motion.blocked;
    attempt.game.apply(move);
  }

  private animateMove(attempt: Attempt, result: MoveResult, delivered = 0): void {
    const image = attempt.board.gifts.get(result.giftId);
    if (!image) return;
    this.tweens.killTweensOf(image);
    image.setScale(GIFT_SCALE);
    attempt.animating = true;
    if (result.blocked) {
      image.setPosition(result.from.x * CELL + 3, result.from.y * CELL + 3);
      this.tweens.add({
        targets: image, x: image.x + this.moveX * 5, y: image.y + this.moveY * 5,
        duration: 55, yoyo: true, ease: "Sine.easeOut", onComplete: () => this.movementDone(attempt),
      });
      attempt.bump.restart();
      if (!attempt.bumpSounded) audio.play("gift_blocked");
      attempt.bumpRequested = false;
      return;
    }
    attempt.tutorial?.close();
    attempt.tutorial = undefined;
    const x = result.to.x * CELL + 3;
    const y = result.to.y * CELL + 3;
    const remaining = Math.abs(x - image.x) + Math.abs(y - image.y);
    const belt = attempt.board.belts.get(result.exitId);
    const passedEdge = belt && ((image.x - x) * this.moveX + (image.y - y) * this.moveY) > 0;
    const arrive = () => {
      if (this.attempt !== attempt) return;
      if (result.exitId === -1) {
        audio.play("gift_drop");
        this.movementDone(attempt);
        return;
      }
      if (!belt) {
        attempt.board.gifts.delete(result.giftId);
        image.destroy();
        this.movementDone(attempt);
        return;
      }
      belt.mouthGlow.setVisible(true);
      attempt.board.pose(belt, "pack");
      attempt.board.layer.bringToTop(image);
      const layer = attempt.board.layer;
      if (!attempt.delivery) layer.add(attempt.delivery = this.emitter("spark", PARTICLES.delivery));
      if (!attempt.snow) layer.add(attempt.snow = this.emitter("snow", PARTICLES.sack));
      const { delivery, snow } = attempt;
      layer.bringToTop(delivery);
      layer.bringToTop(snow);
      image.setOrigin(0.5).setPosition(image.x + image.displayWidth / 2, image.y + image.displayHeight / 2);
      const launchX = belt.image.x;
      const launchY = belt.image.y;
      const launchScale = Math.min(0.67, 0.57 * CELL / Math.max(image.width, image.height));
      const parcel = belt.parcels[Math.min(delivered, belt.parcels.length) - 1];
      const landX = belt.receiver.x + parcel.x;
      const landY = belt.receiver.y + parcel.y;
      const horizontal = outward[belt.side].x !== 0;
      const scaleX = attempt.reduceMotion ? 1 : horizontal ? 1.12 : 0.90;
      const scaleY = attempt.reduceMotion ? 1 : horizontal ? 0.90 : 1.12;
      audio.play("gift_delivery", "belt_whoosh");
      this.tweens.add({
        targets: image, x: launchX, y: launchY, scaleX: launchScale * scaleX, scaleY: launchScale * scaleY,
        duration: 90, ease: "Quad.easeOut",
        onComplete: () => this.tweens.addCounter({
          from: 0, to: 1, duration: 240,
          onUpdate: tween => {
            const progress = tween.getValue() ?? 0;
            const arc = 4 * progress * (1 - progress);
            image.setPosition(Phaser.Math.Linear(launchX, landX, progress),
              Phaser.Math.Linear(launchY, landY, progress) - 0.48 * CELL * arc);
            const scale = launchScale * (1 - 0.88 * progress ** 2);
            image.setAngle(20 * arc).setScale(
              scale * Phaser.Math.Linear(scaleX, 1, progress),
              scale * Phaser.Math.Linear(scaleY, 1, progress),
            );
          },
          onComplete: () => {
            if (this.attempt !== attempt) return;
            belt.mouthGlow.setVisible(false);
            attempt.board.gifts.delete(result.giftId);
            image.destroy();
            if (delivered <= belt.parcels.length) attempt.board.landParcel(parcel);
            delivery.particleTint = color(palette(this).giftColors[belt.color]);
            delivery.explode(12, landX, landY);
            audio.play("gift_delivery");
            if (isColorDone(attempt.game.state(), belt.color)) attempt.board.retireColor(belt.color, snow);
            else attempt.board.pose(belt, "idle");
            this.flash(attempt, 0.12);
            this.movementDone(attempt);
          },
        }),
      });
    };
    if (remaining === 0 || passedEdge) arrive();
    else this.tweens.add({
      targets: image, x, y, duration: Math.min(300, SNAP_MS + Math.max(0, remaining - CELL / 2) * 0.4),
      ease: "Cubic.easeOut", onComplete: arrive,
    });
  }

  private finishBooster(attempt: Attempt, result: GiftRemoval, colors: GiftColor[]): void {
    if (this.attempt !== attempt) return;
    for (const id of result.giftIds) {
      attempt.board.gifts.get(id)?.destroy();
      attempt.board.gifts.delete(id);
    }
    attempt.tutorial?.close();
    attempt.tutorial = undefined;
    const state = attempt.game.state();
    for (const giftColor of colors) {
      if (!isColorDone(state, giftColor)) continue;
      const layer = attempt.board.layer;
      if (!attempt.snow) layer.add(attempt.snow = this.emitter("snow", PARTICLES.sack));
      attempt.board.retireColor(giftColor, attempt.snow);
    }
    this.movementDone(attempt);
  }

  private movementDone(attempt: Attempt): void {
    if (this.attempt !== attempt) return;
    attempt.animating = false;
    this.showTerminal(attempt);
  }

  private flash(attempt: Attempt, strength: number): void {
    this.tweens.killTweensOf(attempt.flash);
    attempt.flash.setAlpha(strength);
    this.tweens.add({ targets: attempt.flash, alpha: 0, duration: 240, ease: "Sine.easeOut" });
  }

  private emitter(name: "spark" | "snow" | "star", maxParticles: number): Emitter {
    const clear = name === "star";
    const snow = name === "snow";
    const { key, frame } = frameFor(this, name);
    const size = this.textures.getFrame(key, frame).width;
    return this.add.particles(0, 0, key, {
      frame, emitting: false, reserve: maxParticles, maxAliveParticles: maxParticles,
      lifespan: clear ? { min: 420, max: 880 } : { min: 270, max: 560 },
      speed: clear ? { min: 90, max: 285 } : { min: 35, max: snow ? 85 : 145 },
      gravityY: clear ? 155 : snow ? 48 : 120, rotate: { min: 0, max: 360 },
      scale: { start: (clear ? 18 : snow ? 14 : 16) / size, end: 0 }, alpha: { start: 1, end: 0 },
    });
  }

  private queueTerminal(attempt: Attempt, status: GameStatus): void {
    if (this.attempt !== attempt) return;
    this.clearDrag();
    attempt.boosters?.cancelSelection();
    if (status === GameStatus.Lost && attempt.game.isDeadlocked()) {
      attempt.terminal = status;
      this.showTerminal(attempt);
      return;
    }
    if (status === GameStatus.Lost) {
      audio.play("timer_timeout");
      this.time.delayedCall(SFX_DURATION.timer_timeout, () => {
        if (this.attempt !== attempt) return;
        attempt.terminal = status;
        this.showTerminal(attempt);
      });
      return;
    }
    attempt.terminal = status;
    this.showTerminal(attempt);
  }

  private showTerminal(attempt: Attempt): void {
    if (attempt.animating || attempt.terminal === undefined) return;
    const terminal = attempt.terminal;
    attempt.terminal = undefined;
    if (terminal === GameStatus.Lost) {
      audio.play("lose_jingle");
      this.showLose(attempt);
      return;
    }
    if (attempt.reward) return;
    if (isLastSecondWin(attempt.timed, attempt.timeLeft)) {
      attempt.timerWarning.setVisible(false);
      attempt.timerRelief.setVisible(true);
      if (!attempt.reduceMotion) {
        attempt.timer.setScale(1.10);
        this.tweens.add({ targets: attempt.timer, scale: 1, duration: 180, ease: "Back.Out" });
      }
    }
    const { meta } = attempt.ports;
    const stars = starsForClear(attempt.level.timeLimit, attempt.timeLeft);
    attempt.reward = meta.clear(attempt.id, stars);
    if (attempt.reward.coins > 0) {
      const coin = attempt.rewardCoin;
      const endX = coin.x;
      const endY = coin.y;
      coin.setPosition(WIDTH / 2, 400).setVisible(true).setDepth(2);
      audio.play("coins_to_wallet");
      this.tweens.add({
        targets: coin, x: endX, y: endY, duration: 540, ease: "Cubic.easeIn",
        onComplete: () => {
          coin.setVisible(false);
          attempt.balance.setText(String(attempt.ports.meta.state().coins));
          audio.play("coins_to_wallet", "wallet");
        },
      });
    }
    for (const belt of attempt.board.belts.values()) attempt.board.pose(belt, "cheer");
    const winParticles = attempt.boostersEnabled ? PARTICLES.boosterWin : PARTICLES.win;
    const celebrate = attempt.celebrate ??= this.emitter("star", winParticles);
    celebrate.explode(winParticles / 2, WIDTH / 2 - 54, 385);
    celebrate.explode(winParticles / 2, WIDTH / 2 + 54, 385);
    this.flash(attempt, 0.24);
    audio.play("win_jingle", stars === 3 ? "perfect_win" : undefined);
    // Let the last conveyor clear the view before the result covers it.
    this.time.delayedCall(CONVEYOR_FAREWELL_MS, () => { if (this.attempt === attempt) this.showWin(attempt, stars); });
  }

  private showWin(attempt: Attempt, stars: number, previousCoins?: number): void {
    const { ports: { meta, ui }, id, dialogs } = attempt;
    const reward = attempt.reward!;
    dialogs.show(once => ui.showWin(this, reward.coins,
      reward.canDouble && meta.canAd("double", id, Date.now()),
      once(() => this.advance(attempt)),
      once(() => this.ad(attempt, "double", granted => {
        if (granted) {
          attempt.reward = { ...reward, coins: reward.coins * 2, canDouble: false };
          attempt.balance.setText(String(meta.state().coins));
        }
        this.showWin(attempt, stars, reward.coins);
      })), reward.decorationPoints, stars, meta.state().settings.reduceMotion, previousCoins));
  }

  private showLose(attempt: Attempt): void {
    const { ports: { meta, ui }, id, dialogs } = attempt;
    const canContinue = !attempt.game.isDeadlocked();
    const hasStock = canContinue && !attempt.timeUsed && meta.state().timeStock > 0;
    const canReward = canContinue && meta.canAd("time", id, Date.now());
    dialogs.show(once => ui.showLose(this, canReward,
      once(() => this.finishLoss(attempt, true)),
      once(() => this.ad(attempt, "time", granted => {
        if (granted) this.grantTime(attempt, TIME_GRANT);
        else this.showLose(attempt);
      })),
      once(() => this.finishLoss(attempt, false)),
      hasStock ? once(() => {
        const seconds = meta.useTimeStock(attempt.metaId);
        if (seconds > 0) this.grantTime(attempt, seconds);
        else this.showLose(attempt);
      }) : undefined, meta.state().settings.reduceMotion));
  }

  private finishLoss(attempt: Attempt, retry: boolean): void {
    const { ports: { meta, ui }, id, dialogs } = attempt;
    const now = Date.now();
    const showInterstitial = meta.offerLossInterstitial(id, now);
    if (meta.finalizeLoss(attempt.metaId)) audio.play("life_lost");
    const canRetry = retry && meta.canPlay();
    const leave = () => this.leave(attempt, canRetry ? "Game" : "Menu", retry && !canRetry);
    if (showInterstitial && meta.beginLossInterstitial(attempt.metaId, now)) {
      dialogs.show(once => ui.showFakeAd(this, once(leave)));
    } else leave();
  }

  private advance(attempt: Attempt): void {
    const { ports: { meta, ui }, id, dialogs } = attempt;
    const now = Date.now();
    const leave = () => this.leave(attempt, "Menu");
    if (meta.currentLevel() !== null && meta.offerInterstitial(id, now) && meta.beginInterstitial(id, now)) {
      dialogs.show(once => ui.showFakeAd(this, once(leave)));
    } else leave();
  }

  private ad(attempt: Attempt, placement: "time" | "double", done: (granted: boolean) => void): void {
    const { ports: { meta, ui }, id, dialogs } = attempt;
    if (!meta.canAd(placement, id, Date.now())) { done(false); return; }
    const finishAd = (completed: boolean) => {
      // The double is guaranteed once accepted, even if the mock ad closes early.
      dialogs.wait<boolean>(resolve => meta.finishAd(placement, id, Date.now(), completed || placement === "double", resolve), done);
    };
    if (placement === "double" && meta.state().noAds) finishAd(false);
    else dialogs.show(once => ui.showFakeAd(this, once(finishAd)));
  }

  private leave(attempt: Attempt, scene: "Game" | "Menu", offerLives = false): void {
    attempt.leaving = true;
    this.clearDrag();
    attempt.dialogs.close();
    if (scene === "Game") this.scene.restart({ levelId: attempt.id });
    else this.scene.start("Menu", { clear: attempt.reward, offerLives });
  }

  private pause(attempt: Attempt): void {
    if (!this.ready(attempt)) return;
    this.tickTimer(attempt, true);
    if (!this.ready(attempt)) return;
    this.clearDrag();
    attempt.boosters?.cancelSelection();
    audio.pauseMusic(true);
    attempt.dialogs.show(once => attempt.ports.ui.showPause(this,
      once(() => audio.pauseMusic(false)), once(() => this.leave(attempt, "Game")),
      once(() => this.leave(attempt, "Menu"))));
  }

  private buyTime(attempt: Attempt): void {
    if (attempt.timeUsed || !this.ready(attempt)) return;
    this.tickTimer(attempt, true);
    if (!this.ready(attempt)) return;
    this.clearDrag();
    attempt.boosters?.cancelSelection();
    const { meta, ui } = attempt.ports;
    const seconds = meta.useTimeStock(attempt.metaId);
    if (seconds > 0) { this.grantTime(attempt, seconds); return; }
    attempt.dialogs.show(once => ui.showTimePurchase(this, meta.state().coins, TIME_COST, once(() => {
      if (meta.buyTime()) {
        this.grantTime(attempt, TIME_GRANT);
        attempt.balance.setText(String(meta.state().coins));
      }
      else {
        attempt.feedback.setText(t("shop.insufficient"));
        audio.play("insufficient_coins");
        attempt.feedbackTimer?.remove(false);
        attempt.feedbackTimer = this.time.delayedCall(2200, () => { attempt.feedback.setText(""); });
      }
    }), once(() => {})));
  }

  private grantTime(attempt: Attempt, seconds: number): void {
    attempt.timeUsed = true;
    if (attempt.timeButton) {
      fitText(attempt.timeButton.disableInteractive().setText(t("game.time.used")), 150, 12);
    }
    attempt.game.addTime(seconds);
    audio.play("time_extended");
  }
}
