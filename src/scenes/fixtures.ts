import economy from "../meta/economy.json";
import { GameEvent, GameStatus, GiftColor, Side } from "../shared/types";
import type { Game, GameState, LevelData, MoveResult, SaveData } from "../shared/types";
import { fixturePopups } from "./fixturePopups";
import { LAST_LEVEL, TIME_COST } from "./geometry";
import type { Meta, ScenePorts } from "./ports";

function getLevel(id: number): LevelData {
  return {
    id, name: id === 1 ? "Перші подарунки" : "Майстерня Санти",
    grid: [" .... ", "......", "..#...", "......", " .... "],
    gifts: [
      { id: 1, color: GiftColor.Red, x: 2, y: 1, w: 1, h: 1 },
      { id: 2, color: GiftColor.Blue, x: id === 1 ? 2 : 1, y: 3, w: 2, h: 1 },
    ],
    exits: [
      { id: 1, color: GiftColor.Red, side: Side.Right, offset: 1, width: 1 },
      { id: 2, color: GiftColor.Blue, side: Side.Bottom, offset: 2, width: 2 },
    ],
    timeLimit: id === 1 ? 0 : 15,
  };
}

// Scripted demonstration of the event contract on the fixture board.
function createGame(level: LevelData): Game {
  const state: GameState = {
    levelId: level.id, status: GameStatus.Playing,
    gifts: level.gifts.map(gift => ({ ...gift, delivered: false })),
    timeLeft: level.timeLimit, remaining: [1, 1, 0, 0, 0], moves: 0,
  };
  const listeners = new Map<GameEvent, Array<(payload: unknown) => void>>();
  const snapshot = (): GameState => ({
    ...state, gifts: state.gifts.map(gift => ({ ...gift })), remaining: state.remaining.slice(),
  });
  const emit = (event: GameEvent, payload: unknown) => {
    for (const listener of listeners.get(event) ?? []) listener(payload);
  };

  return {
    state: snapshot,
    on(event, cb) {
      const registered = listeners.get(event);
      if (registered) registered.push(cb);
      else listeners.set(event, [cb]);
    },
    apply(move) {
      const gift = state.gifts.find(candidate => candidate.id === move.giftId && !candidate.delivered);
      const from = { x: gift?.x ?? -1, y: gift?.y ?? -1 };
      const result: MoveResult = { giftId: move.giftId, from, to: { ...from }, exitId: -1, blocked: true, spawned: [] };
      if (state.status !== GameStatus.Playing) return result;
      if (gift && ((gift.id === 1 && move.dx === 1 && move.dy === 0)
                || (gift.id === 2 && gift.x === 2 && move.dy === 1 && move.dx === 0))) {
        result.to = gift.id === 1 ? { x: 5, y: 1 } : { x: 2, y: 4 };
        result.blocked = false;
        result.exitId = gift.id;
        gift.x = result.to.x;
        gift.y = result.to.y;
        gift.delivered = true;
        state.remaining[gift.color] = 0;
        if (!state.remaining.some(Boolean)) state.status = GameStatus.Won;
      } else if (gift?.id === 2 && gift.x === 1 && move.dx === 1 && move.dy === 0) {
        gift.x = 2;
        result.to.x = 2;
        result.blocked = false;
      }
      if (!result.blocked) state.moves++;
      emit(GameEvent.MoveApplied, result);
      if (!result.blocked) {
        if (result.exitId !== -1) emit(GameEvent.Delivered, result);
        emit(GameEvent.StateChanged, snapshot());
        if (state.status === GameStatus.Won) emit(GameEvent.LevelWon, snapshot());
      }
      return result;
    },
    tick(seconds) {
      if (!level.timeLimit || state.status !== GameStatus.Playing || seconds <= 0) return;
      state.timeLeft = Math.max(0, state.timeLeft - seconds);
      if (state.timeLeft === 0) state.status = GameStatus.Lost;
      emit(GameEvent.StateChanged, snapshot());
      if (state.status === GameStatus.Lost) emit(GameEvent.LevelLost, snapshot());
    },
    addTime(seconds) {
      if (!level.timeLimit || state.status === GameStatus.Won || seconds <= 0) return;
      state.status = GameStatus.Playing;
      state.timeLeft += seconds;
      emit(GameEvent.StateChanged, snapshot());
    },
  };
}

function sessionMeta(): Meta {
  const save: SaveData = {
    version: 1, unlockedLevel: 1, stars: Array<number>(LAST_LEVEL + 1).fill(0), coins: 200,
    noAds: false, starterPackBought: false, settings: { music: true, sfx: true }, firstClearRewarded: [],
  };
  const items = [
    { id: "coinsSmall", label: "Жменя монет", coins: 100 },
    { id: "coinsLarge", label: "Мішок монет", coins: 300 },
    { id: "starter", label: "Стартовий набір", coins: 500 },
    { id: "noAds", label: "Без реклами", coins: 0 },
  ];
  let active = 0;
  let cleared = false;
  let timeClaimed = false;
  let doublePending = false;
  let rewarded = false;
  const { firstLevel, levelGap, intervalMs } = economy.interstitial;
  let interstitial = { level: -Infinity, at: -Infinity };
  let interstitialPrompt = { level: -Infinity, at: -Infinity };
  const canAd: Meta["canAd"] = (placement, id, now) => {
    if (id !== active) return false;
    if (placement === "time") return !cleared && !timeClaimed;
    if (placement === "double") return doublePending;
    return placement === "interstitial" && cleared && !rewarded && !save.noAds
      && id >= firstLevel && id < LAST_LEVEL && id - interstitial.level >= levelGap && now - interstitial.at >= intervalMs;
  };

  return {
    state: () => ({
      ...save, settings: { ...save.settings }, stars: save.stars.slice(),
      firstClearRewarded: save.firstClearRewarded.slice(),
    }),
    catalog: () => items.map(item => ({ ...item })),
    beginAttempt(id) {
      active = id;
      cleared = timeClaimed = doublePending = rewarded = false;
    },
    clear(id) {
      if (id !== active || cleared) return { coins: 0, stars: 0, canDouble: false };
      cleared = true;
      save.unlockedLevel = Math.max(save.unlockedLevel, Math.min(id + 1, LAST_LEVEL));
      if (save.stars[id]) return { coins: 0, stars: 0, canDouble: false };
      save.stars[id] = 1;
      save.firstClearRewarded.push(id);
      save.coins += 50;
      doublePending = true;
      return { coins: 50, stars: 1, canDouble: true };
    },
    setSettings(music, sfx) { save.settings = { music, sfx }; },
    buyTime() {
      if (!active || cleared || save.coins < TIME_COST) return false;
      save.coins -= TIME_COST;
      return true;
    },
    purchase(id, confirmed, done) {
      const item = items.find(entry => entry.id === id);
      if (!confirmed || !item || (id === "starter" && save.starterPackBought) || (id === "noAds" && save.noAds)) {
        done(false);
        return;
      }
      save.coins += item.coins;
      if (id === "starter") save.starterPackBought = true;
      if (id === "noAds") save.noAds = true;
      done(true);
    },
    canAd,
    offerInterstitial(id, now) {
      if (!canAd("interstitial", id, now)
        || id - interstitialPrompt.level < levelGap || now - interstitialPrompt.at < intervalMs) return false;
      interstitialPrompt = { level: id, at: now };
      return true;
    },
    beginInterstitial(id, now) {
      if (!canAd("interstitial", id, now)) return false;
      interstitial = { level: id, at: now };
      return true;
    },
    finishAd(placement, id, now, completed, done) {
      if (!completed || placement === "interstitial" || !canAd(placement, id, now)) {
        done(false);
        return;
      }
      rewarded = true;
      if (placement === "time") timeClaimed = true;
      if (placement === "double") {
        doublePending = false;
        save.coins += 50;
      }
      done(true);
    },
  };
}

export const fixturePorts: ScenePorts = {
  createGame, getLevel, meta: sessionMeta(), ui: fixturePopups, atlasAvailable: false,
};
