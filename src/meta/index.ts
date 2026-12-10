import { coinAmount, t, type Locale } from "../i18n";
import uk from "../i18n/locales/uk.json";
import type { SaveData } from "../shared/types";
import economy from "./economy.json";
import menu from "./menu.json";
import {
  BOOSTER_KINDS,
  INTERSTITIAL_KEY,
  INTERSTITIAL_PROMPT_KEY,
  SAVE_KEY,
  isAvatarIndex,
  isLevelId,
  isTimestamp,
  normalizeInterstitial,
  normalizeInterstitialCount,
  normalizeSave,
  readRecord,
  writeRecord,
  writeSave,
} from "./storage";
import type { BoosterInventory, BoosterKind, InterstitialRecord, MetaSaveData, SaveStore } from "./storage";

export { BOOSTER_KINDS } from "./storage";
export type { BoosterInventory, BoosterKind, MetaSaveData, SaveStore } from "./storage";

export interface ShopItem {
  id: string;
  label: string;
  coins: number;
}

export interface ClearReward {
  coins: number;
  stars: number;
  canDouble: boolean;
}

export interface Meta {
  state(): SaveData;
  catalog(): ShopItem[];
  beginAttempt(levelId: number): void;
  clear(levelId: number): ClearReward;
  setSettings(music: boolean, sfx: boolean): void;
  buyTime(): boolean;
  purchase(id: string, confirmed: boolean, done: (granted: boolean) => void): void;
  canAd(placement: string, levelId: number, nowMs: number): boolean;
  offerInterstitial(levelId: number, nowMs: number): boolean;
  beginInterstitial(levelId: number, nowMs: number): boolean;
  finishAd(
    placement: string,
    levelId: number,
    nowMs: number,
    completed: boolean,
    done: (granted: boolean) => void,
  ): void;
}

export interface MenuShopItem extends ShopItem {
  costCoins: number | null;
  priceUsdCents: number | null;
  bonusPercent?: number;
  refillLives?: boolean;
  timeStock?: number;
  purchased: boolean;
}

export interface MenuClearReward extends ClearReward {
  decorationPoints: number;
}

export interface DecorationProgress {
  points: number;
  stage: number;
  pendingStage: number | null;
  progressToNext: { have: number; need: number };
  completedLabel: string | null;
}

export interface Profile {
  name: string;
  avatarIndex: number;
  stars: number;
  levelsCleared: number;
  totalLevels: number;
  currentLevelId: number | null;
  gameCompleted: boolean;
}

export interface LeaderboardRow {
  rank: number;
  name: string;
  avatarIndex: number;
  stars: number;
  levelsCleared: number;
  isPlayer: boolean;
}

export interface Leaderboard {
  isDemo: boolean;
  label: string;
  rows: LeaderboardRow[];
}

export enum CoinPurchaseResult {
  Purchased = "purchased",
  InsufficientBalance = "insufficient_balance",
  Full = "full",
}

export type Difficulty = "normal" | "hard" | "very_hard";
export interface LevelDifficulty {
  difficulty: Difficulty;
  label: string;
  symbol: string;
}

export interface WheelPrize {
  coins: number;
  lives: number;
  weight: number;
}

export interface WheelState {
  spinning: boolean;
  spinsLeft: number;
  spinId: number | null;
  prizeIndex: number | null;
}

export interface Reward {
  coins: number;
  lives: number;
  timeStock: number;
}

export interface MilestoneReward {
  coins: number;
  booster: BoosterKind | null;
  boosterCount: number;
}

export interface DailyReward {
  day: number;
  canClaim: boolean;
  nextClaimAt: number | null;
  reward: Reward;
}

export interface MilestoneProgress {
  cleared: number;
  nextMilestone: number | null;
  into: number;
  span: number;
  claimable: boolean;
  claimedCount: number;
}

export interface MenuMeta extends Meta {
  state(): MetaSaveData;
  markComicSeen(): void;
  catalog(): MenuShopItem[];
  currentLevel(): number | null;
  canPlay(): boolean;
  maxLives(): number;
  beginAttempt(levelId: number): number | null;
  finalizeLoss(attemptId: number): boolean;
  offerLossInterstitial(levelId: number, nowMs: number): boolean;
  beginLossInterstitial(attemptId: number, nowMs: number): boolean;
  clear(levelId: number, rating?: number): MenuClearReward;
  getStars(levelId: number): number;
  setStars(levelId: number, stars: number): void;
  decoration(): DecorationProgress;
  canPlaceDecoration(): boolean;
  placeDecoration(): number | null;
  difficulty(levelId: number): LevelDifficulty | null;
  buyLives(): CoinPurchaseResult;
  buyTimeStock(): CoinPurchaseResult;
  useTimeStock(attemptId: number): number;
  setSettings(music: boolean, sfx: boolean, reduceMotion?: boolean): void;
  setReduceMotion(reduceMotion: boolean): void;
  setLocale(locale: Locale): void;
  profile(): Profile;
  setProfile(name: string, avatarIndex: number): boolean;
  leaderboard(): Leaderboard;
  wheelPrizes(): WheelPrize[];
  wheelState(): WheelState;
  spin(rng: () => number): number | null;
  finishSpin(spinId: number): boolean;
  getDailyReward(): DailyReward;
  claimDailyReward(): Reward | null;
  getMilestoneProgress(): MilestoneProgress;
  claimMilestone(rng?: () => number): MilestoneReward | null;
  getBoosters(): BoosterInventory;
  useBooster(kind: BoosterKind): boolean;
  grantBooster(kind: BoosterKind, n: number): void;
}

interface Attempt {
  id: number;
  levelId: number;
  cleared: boolean;
  timeUsed: boolean;
  rewardedTimeUsed: boolean;
  pendingDouble: boolean;
  rewardedDoubleUsed: boolean;
  interstitialDue: boolean;
  interstitialOffered: boolean;
  interstitialShown: boolean;
}

interface WheelSpin {
  id: number;
  prizeIndex: number;
}

const { lives, decoration, wheel, dailyReward, milestones } = economy.demoBalance;
const difficultyByLevel: Readonly<Partial<Record<number, Difficulty>>> =
  menu.difficultyByLevel as Partial<Record<number, Difficulty>>;
const msPerDay = 24 * 60 * 60 * 1000;

function localDay(now: number): number {
  if (!isTimestamp(now)) return NaN;
  const date = new Date(now);
  // Encode the local date on a uniform calendar so DST cannot change the day gap.
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / msPerDay;
}

function localMidnight(day: number): number | null {
  const date = new Date(day * msPerDay);
  const midnight = new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()).getTime();
  return Number.isFinite(midnight) ? midnight : null;
}

function hasInterstitialInterval(last: InterstitialRecord, nowMs: number): boolean {
  return last.shownAtMs === null || nowMs - last.shownAtMs >= economy.interstitial.intervalMs;
}

class OfflineMeta implements MenuMeta {
  private readonly save: MetaSaveData;
  private readonly saveWritable: boolean;
  private readonly impressionWritable: boolean;
  private readonly promptWritable: boolean;
  private lastImpression: InterstitialRecord;
  private lastPrompt: InterstitialRecord;
  private finishedWithoutAd: number;
  private attempt: Attempt | null = null;
  private attemptId = 0;
  private pendingLossAd: Attempt | null = null;
  private spinId = 0;
  private selectingPrize = false;
  private selectingMilestone = false;
  private activeSpin: WheelSpin | null = null;

  constructor(private readonly store: SaveStore, private readonly nowMs: () => number) {
    const saveRecord = readRecord(store, SAVE_KEY);
    this.save = normalizeSave(saveRecord.data);
    this.saveWritable = saveRecord.writable;
    const previousSettings = saveRecord.data.settings;
    const previousLocale = previousSettings && typeof previousSettings === "object" && "locale" in previousSettings
      ? previousSettings.locale : undefined;
    if (saveRecord.data.earnedDecorationPoints === undefined || saveRecord.data.decorationPoints !== undefined
      || previousLocale !== this.save.settings.locale || saveRecord.data.comicSeen !== this.save.comicSeen) {
      this.persistSave();
    }

    const now = this.nowMs();
    const loadedAt = isTimestamp(now) ? now : Date.now();
    const impressionRecord = readRecord(store, INTERSTITIAL_KEY);
    this.lastImpression = normalizeInterstitial(impressionRecord.data, loadedAt);
    this.impressionWritable = impressionRecord.writable;
    this.finishedWithoutAd = normalizeInterstitialCount(impressionRecord.data);
    if (this.lastImpression.shownAtMs === loadedAt && impressionRecord.data.shownAtMs !== loadedAt) {
      this.persistInterstitial();
    }

    const promptRecord = readRecord(store, INTERSTITIAL_PROMPT_KEY);
    this.lastPrompt = normalizeInterstitial(promptRecord.data, loadedAt);
    this.promptWritable = promptRecord.writable;
    if (this.promptWritable && this.lastPrompt.shownAtMs === loadedAt && promptRecord.data.shownAtMs !== loadedAt) {
      writeRecord(store, INTERSTITIAL_PROMPT_KEY, this.lastPrompt);
    }
  }

  state(): MetaSaveData {
    return {
      ...this.save,
      stars: [...this.save.stars],
      bestStars: [...this.save.bestStars],
      settings: { ...this.save.settings },
      firstClearRewarded: [...this.save.firstClearRewarded],
      profile: { ...this.save.profile },
      wheel: { ...this.save.wheel },
      dailyReward: { ...this.save.dailyReward },
      boosters: this.getBoosters(),
      boostersUnlocked: { ...this.save.boostersUnlocked },
    };
  }

  markComicSeen(): void {
    if (this.save.comicSeen) return;
    this.save.comicSeen = true;
    this.persistSave();
  }

  catalog(): MenuShopItem[] {
    const items: MenuShopItem[] = economy.shop.map(item => ({
      ...item,
      label: item.id.startsWith("coins") ? coinAmount(item.coins) : t(`shop.offer.${item.id}`),
      costCoins: null,
      purchased: (item.id === "starter" && this.save.starterPackBought) || (item.id === "noAds" && this.save.noAds),
    }));
    items.push(
      { id: "lives", label: t("shop.offer.lives"), coins: 0, costCoins: lives.refillCost, priceUsdCents: null, purchased: false },
      { id: "time", label: t("shop.offer.time"), coins: 0, costCoins: economy.time.cost, priceUsdCents: null, purchased: false },
    );
    return items;
  }

  currentLevel(): number | null {
    return this.save.gameCompleted ? null : this.save.unlockedLevel;
  }

  canPlay(): boolean {
    return this.save.lives > 0 && this.currentLevel() !== null;
  }

  maxLives(): number {
    return lives.max;
  }

  beginAttempt(levelId: number): number | null {
    this.attempt = null;
    this.pendingLossAd = null;
    if (!isLevelId(levelId) || levelId > this.save.unlockedLevel || !this.canPlay()) return null;
    this.attempt = {
      id: ++this.attemptId,
      levelId,
      cleared: false,
      timeUsed: false,
      rewardedTimeUsed: false,
      pendingDouble: false,
      rewardedDoubleUsed: false,
      // The first ad can run on the second finish. Later ads wait for two prior misses.
      interstitialDue: this.finishedWithoutAd >= economy.interstitial.maxAttemptsBetween
        - Number(this.lastImpression.shownAtMs === null),
      interstitialOffered: false,
      interstitialShown: false,
    };
    let unlocked = false;
    for (const kind of BOOSTER_KINDS) {
      if (this.save.boostersUnlocked[kind] || levelId < economy.boosters.unlockLevels[kind]) continue;
      this.save.boostersUnlocked[kind] = true;
      this.creditBooster(kind, economy.boosters.unlockGrant);
      unlocked = true;
    }
    if (unlocked) this.persistSave();
    return this.attempt.id;
  }

  getBoosters(): BoosterInventory {
    return { ...this.save.boosters };
  }

  useBooster(kind: BoosterKind): boolean {
    if (this.save.boosters[kind] === 0) return false;
    this.save.boosters[kind]--;
    this.persistSave();
    return true;
  }

  grantBooster(kind: BoosterKind, n: number): void {
    if (!Number.isSafeInteger(n) || n <= 0) return;
    this.creditBooster(kind, n);
    this.persistSave();
  }

  finalizeLoss(attemptId: number): boolean {
    const attempt = this.attempt;
    if (!attempt || attempt.id !== attemptId || attempt.cleared) return false;
    this.attempt = null;
    this.save.lives--;
    this.persistSave();
    this.countInterstitialFinish(attempt.levelId, economy.interstitial.lossFirstLevel);
    return true;
  }

  clear(levelId: number, rating = 0): MenuClearReward {
    const attempt = this.attempt;
    const noReward = { coins: 0, stars: 0, canDouble: false, decorationPoints: 0 };
    if (!attempt || attempt.levelId !== levelId || attempt.cleared) {
      return noReward;
    }
    attempt.cleared = true;
    this.countInterstitialFinish(levelId, economy.interstitial.firstLevel);
    if (this.save.stars[levelId] !== 0) {
      this.setStars(levelId, rating);
      return noReward;
    }
    this.updateBestStars(levelId, rating);

    const { coins, stars, decorationPoints } = economy.firstClear;
    this.creditCoins(coins);
    this.save.decorationPoints = Math.min(Number.MAX_SAFE_INTEGER, this.save.decorationPoints + decorationPoints);
    this.save.stars[levelId] = stars;
    this.save.firstClearRewarded.push(levelId);
    this.save.firstClearRewarded.sort((a, b) => a - b);
    const next = Math.min(levelId + 1, economy.campaign.lastLevel);
    this.save.unlockedLevel = Math.max(next, this.save.unlockedLevel);
    this.save.gameCompleted = levelId === economy.campaign.lastLevel;
    attempt.pendingDouble = true;
    this.persistSave();
    return { coins, stars, canDouble: true, decorationPoints };
  }

  getStars(levelId: number): number {
    return isLevelId(levelId) ? this.save.bestStars[levelId] : 0;
  }

  setStars(levelId: number, stars: number): void {
    if (this.updateBestStars(levelId, stars)) this.persistSave();
  }

  private updateBestStars(levelId: number, stars: number): boolean {
    if (!isLevelId(levelId) || !Number.isInteger(stars) || stars > 3 || stars <= this.getStars(levelId)) return false;
    this.save.bestStars[levelId] = stars;
    return true;
  }

  decoration(): DecorationProgress {
    const points = this.save.decorationPoints;
    const stage = this.save.placedDecorationStage;
    const finished = stage === decoration.maxStage;
    return {
      points,
      stage,
      pendingStage: this.canPlaceDecoration() ? stage + 1 : null,
      progressToNext: finished ? { have: 0, need: 0 } : {
        have: Math.min(decoration.pointsPerStage, points - stage * decoration.pointsPerStage),
        need: decoration.pointsPerStage,
      },
      completedLabel: finished ? t("menu.decorFinished").replace("\n", " ") : null,
    };
  }

  canPlaceDecoration(): boolean {
    const stage = this.save.placedDecorationStage;
    return stage < decoration.maxStage && this.save.decorationPoints >= (stage + 1) * decoration.pointsPerStage;
  }

  placeDecoration(): number | null {
    if (!this.canPlaceDecoration()) return null;
    const stage = ++this.save.placedDecorationStage;
    this.persistSave();
    return stage;
  }

  difficulty(levelId: number): LevelDifficulty | null {
    if (!isLevelId(levelId)) return null;
    const difficulty = difficultyByLevel[levelId] ?? "normal";
    return { difficulty, label: t(`menu.difficulty.${difficulty}`), symbol: menu.difficulty[difficulty].symbol };
  }

  setSettings(music: boolean, sfx: boolean, reduceMotion = this.save.settings.reduceMotion): void {
    const settings = this.save.settings;
    if (settings.music === music && settings.sfx === sfx && settings.reduceMotion === reduceMotion) return;
    this.save.settings = { ...settings, music, sfx, reduceMotion };
    this.persistSave();
  }

  setLocale(locale: Locale): void {
    if (this.save.settings.locale === locale) return;
    this.save.settings.locale = locale;
    this.persistSave();
  }

  setReduceMotion(reduceMotion: boolean): void {
    const { music, sfx } = this.save.settings;
    this.setSettings(music, sfx, reduceMotion);
  }

  buyLives(): CoinPurchaseResult {
    if (this.save.lives === lives.max) return CoinPurchaseResult.Full;
    if (this.save.coins < lives.refillCost) return CoinPurchaseResult.InsufficientBalance;
    this.save.coins -= lives.refillCost;
    this.save.lives = lives.max;
    this.persistSave();
    return CoinPurchaseResult.Purchased;
  }

  buyTimeStock(): CoinPurchaseResult {
    if (this.save.timeStock === Number.MAX_SAFE_INTEGER) return CoinPurchaseResult.Full;
    if (this.save.coins < economy.time.cost) return CoinPurchaseResult.InsufficientBalance;
    this.save.coins -= economy.time.cost;
    this.save.timeStock++;
    this.persistSave();
    return CoinPurchaseResult.Purchased;
  }

  useTimeStock(attemptId: number): number {
    const attempt = this.attempt;
    if (!attempt || attempt.id !== attemptId || attempt.levelId === economy.campaign.firstLevel || attempt.cleared || attempt.timeUsed || this.save.timeStock === 0) return 0;
    attempt.timeUsed = true;
    this.save.timeStock--;
    this.persistSave();
    return economy.time.seconds;
  }

  buyTime(): boolean {
    const attempt = this.attempt;
    if (!attempt || attempt.levelId === economy.campaign.firstLevel || attempt.cleared || attempt.timeUsed || this.save.coins < economy.time.cost) return false;
    attempt.timeUsed = true;
    this.save.coins -= economy.time.cost;
    this.persistSave();
    return true;
  }

  purchase(id: string, confirmed: boolean, done: (granted: boolean) => void): void {
    if (id === "lives" || id === "time") {
      done(confirmed && (id === "lives" ? this.buyLives() : this.buyTimeStock()) === CoinPurchaseResult.Purchased);
      return;
    }
    const item = economy.shop.find(offer => offer.id === id);
    if (!confirmed || !item || (id === "starter" && this.save.starterPackBought)
      || (id === "noAds" && this.save.noAds)) {
      done(false);
      return;
    }
    if (id === "starter") this.save.starterPackBought = true;
    if (id === "noAds") this.save.noAds = true;
    if (item.refillLives) this.save.lives = lives.max;
    if (item.timeStock) this.save.timeStock = Math.min(Number.MAX_SAFE_INTEGER, this.save.timeStock + item.timeStock);
    this.creditCoins(item.coins);
    this.persistSave();
    done(true);
  }

  profile(): Profile {
    return {
      ...this.save.profile,
      stars: this.save.stars.reduce((total, count) => total + count, 0),
      levelsCleared: this.save.firstClearRewarded.length,
      totalLevels: economy.campaign.lastLevel,
      currentLevelId: this.currentLevel(),
      gameCompleted: this.save.gameCompleted,
    };
  }

  setProfile(name: string, avatarIndex: number): boolean {
    const trimmed = name.trim();
    if (!trimmed || !isAvatarIndex(avatarIndex)) return false;
    if (trimmed === this.save.profile.name && avatarIndex === this.save.profile.avatarIndex) return true;
    this.save.profile = { name: trimmed, avatarIndex };
    this.persistSave();
    return true;
  }

  leaderboard(): Leaderboard {
    const entries = menu.leaderboard.players.map(({ id, ...player }) => ({
      ...player, name: t(`leaderboard.name.${id}`), isPlayer: false,
    }));
    const { name, avatarIndex, stars, levelsCleared } = this.profile();
    entries.push({
      name: name === uk["profile.player"] ? t("profile.player") : name, avatarIndex, stars, levelsCleared, isPlayer: true,
    });
    entries.sort((a, b) => b.stars - a.stars || b.levelsCleared - a.levelsCleared);
    return {
      isDemo: true,
      label: t("menu.demoLeaderboard"),
      rows: entries.map((entry, i) => ({ rank: i + 1, ...entry })),
    };
  }

  wheelPrizes(): WheelPrize[] {
    return wheel.prizes.map(prize => ({ ...prize }));
  }

  wheelState(): WheelState {
    return {
      spinning: this.selectingPrize || this.activeSpin !== null,
      spinsLeft: this.spinsLeft(this.utcDay()),
      spinId: this.activeSpin?.id ?? null,
      prizeIndex: this.activeSpin?.prizeIndex ?? null,
    };
  }

  spin(rng: () => number): number | null {
    if (this.selectingPrize || this.activeSpin !== null) return null;
    const day = this.utcDay();
    if (day === null || this.spinsLeft(day) === 0) return null;
    this.selectingPrize = true;
    try {
      const roll = rng();
      if (!Number.isFinite(roll) || roll < 0 || roll >= 1) return null;
      const total = wheel.prizes.reduce((sum, prize) => sum + prize.weight, 0);
      if (total <= 0) return null;
      let boundary = 0;
      const prizeIndex = wheel.prizes.findIndex(prize => {
        boundary += prize.weight;
        return roll < boundary / total;
      });
      const prize = wheel.prizes[prizeIndex];
      if (!prize) return null;

      const spinsUsed = day === this.save.wheel.day ? this.save.wheel.spinsUsed : 0;
      this.save.wheel = { day, spinsUsed: spinsUsed + 1 };
      this.creditCoins(prize.coins);
      this.save.lives = Math.min(lives.max, this.save.lives + prize.lives);
      this.activeSpin = { id: ++this.spinId, prizeIndex };
      this.persistSave();
      return prizeIndex;
    } finally {
      this.selectingPrize = false;
    }
  }

  finishSpin(spinId: number): boolean {
    if (this.selectingPrize || this.activeSpin?.id !== spinId) return false;
    this.activeSpin = null;
    return true;
  }

  getDailyReward(): DailyReward {
    return this.dailyRewardOn(localDay(this.nowMs()));
  }

  claimDailyReward(): Reward | null {
    const today = localDay(this.nowMs());
    const { day, canClaim, reward } = this.dailyRewardOn(today);
    if (!canClaim) return null;
    this.save.dailyReward = { lastClaimDay: today, day };
    this.creditReward(reward);
    this.persistSave();
    return reward;
  }

  getMilestoneProgress(): MilestoneProgress {
    const { span } = milestones;
    const cleared = this.save.firstClearRewarded.length;
    const claimedCount = this.save.milestonesClaimed;
    const next = (claimedCount + 1) * span;
    const levelCount = economy.campaign.lastLevel - economy.campaign.firstLevel + 1;
    const nextMilestone = next <= levelCount ? next : null;
    return {
      cleared,
      nextMilestone,
      into: Math.min(span, Math.max(0, cleared - claimedCount * span)),
      span,
      claimable: nextMilestone !== null && cleared >= nextMilestone,
      claimedCount,
    };
  }

  claimMilestone(rng: () => number = Math.random): MilestoneReward | null {
    if (this.selectingMilestone || !this.getMilestoneProgress().claimable) return null;
    const unlocked = BOOSTER_KINDS.filter(kind => this.save.boostersUnlocked[kind]);
    let booster: BoosterKind | null = null;
    if (unlocked.length) {
      this.selectingMilestone = true;
      let sample: number;
      try { sample = rng(); }
      finally { this.selectingMilestone = false; }
      if (!Number.isFinite(sample) || sample < 0 || sample >= 1) return null;
      const total = milestones.coinWeight + unlocked.length * milestones.boosterWeight;
      const roll = sample * total;
      if (roll >= milestones.coinWeight) {
        booster = unlocked[Math.min(unlocked.length - 1, Math.floor((roll - milestones.coinWeight) / milestones.boosterWeight))];
      }
    }
    const reward = { coins: booster ? 0 : milestones.coins, booster, boosterCount: booster ? milestones.boosterCount : 0 };
    this.save.milestonesClaimed++;
    if (booster) this.creditBooster(booster, reward.boosterCount);
    else this.creditCoins(reward.coins);
    this.persistSave();
    return reward;
  }

  canAd(placement: string, levelId: number, nowMs: number): boolean {
    const attempt = this.attempt;
    if (!attempt || attempt.levelId !== levelId) return false;
    if (placement === "time") return levelId !== economy.campaign.firstLevel && !attempt.cleared && !attempt.timeUsed;
    if (placement === "double") return attempt.cleared && attempt.pendingDouble;
    return placement === "interstitial" && attempt.cleared
      && this.canShowInterstitial(attempt, economy.interstitial.firstLevel, nowMs);
  }

  private canShowInterstitial(attempt: Attempt, firstLevel: number, nowMs: number): boolean {
    return attempt.interstitialDue && !attempt.interstitialShown && !this.save.noAds
      && !attempt.rewardedTimeUsed && !attempt.rewardedDoubleUsed
      && attempt.levelId >= firstLevel && attempt.levelId < economy.campaign.lastLevel
      && isTimestamp(nowMs) && hasInterstitialInterval(this.lastImpression, nowMs)
      && (attempt.interstitialOffered || hasInterstitialInterval(this.lastPrompt, nowMs));
  }

  offerInterstitial(levelId: number, nowMs: number): boolean {
    const attempt = this.attempt;
    if (!attempt || attempt.interstitialOffered || !this.canAd("interstitial", levelId, nowMs)) return false;
    this.recordInterstitialPrompt(attempt, nowMs);
    return true;
  }

  beginInterstitial(levelId: number, nowMs: number): boolean {
    const attempt = this.attempt;
    if (!attempt || !this.canAd("interstitial", levelId, nowMs)) return false;
    attempt.interstitialShown = true;
    this.recordInterstitial(levelId, nowMs);
    return true;
  }

  offerLossInterstitial(levelId: number, nowMs: number): boolean {
    const attempt = this.attempt;
    if (!attempt || attempt.levelId !== levelId || attempt.cleared || attempt.interstitialOffered
      || !this.canShowInterstitial(attempt, economy.interstitial.lossFirstLevel, nowMs)) {
      return false;
    }
    this.pendingLossAd = attempt;
    this.recordInterstitialPrompt(attempt, nowMs);
    return true;
  }

  beginLossInterstitial(attemptId: number, nowMs: number): boolean {
    const attempt = this.pendingLossAd;
    if (!attempt || attempt.id !== attemptId || this.attempt
      || !this.canShowInterstitial(attempt, economy.interstitial.lossFirstLevel, nowMs)) return false;
    this.pendingLossAd = null;
    this.recordInterstitial(attempt.levelId, nowMs);
    return true;
  }

  private recordInterstitialPrompt(attempt: Attempt, nowMs: number): void {
    attempt.interstitialOffered = true;
    this.lastPrompt = { version: 1, levelId: attempt.levelId, shownAtMs: nowMs };
    if (this.promptWritable) writeRecord(this.store, INTERSTITIAL_PROMPT_KEY, this.lastPrompt);
  }

  private countInterstitialFinish(levelId: number, firstLevel: number): void {
    if (levelId < firstLevel || levelId >= economy.campaign.lastLevel
      || this.finishedWithoutAd >= economy.interstitial.maxAttemptsBetween) return;
    this.finishedWithoutAd++;
    this.persistInterstitial();
  }

  private recordInterstitial(levelId: number, nowMs: number): void {
    this.lastImpression = { version: 1, levelId, shownAtMs: nowMs };
    this.finishedWithoutAd = 0;
    this.persistInterstitial();
  }

  private persistInterstitial(): void {
    if (this.impressionWritable) {
      writeRecord(this.store, INTERSTITIAL_KEY, { ...this.lastImpression, finishedWithoutAd: this.finishedWithoutAd });
    }
  }

  finishAd(
    placement: string,
    levelId: number,
    nowMs: number,
    completed: boolean,
    done: (granted: boolean) => void,
  ): void {
    const attempt = this.attempt;
    if (!completed || !attempt || (placement !== "time" && placement !== "double")
      || !this.canAd(placement, levelId, nowMs)) {
      done(false);
      return;
    }
    if (placement === "time") {
      attempt.timeUsed = true;
      attempt.rewardedTimeUsed = true;
    } else {
      attempt.pendingDouble = false;
      attempt.rewardedDoubleUsed = true;
      this.creditCoins(economy.firstClear.coins);
      this.persistSave();
    }
    done(true);
  }

  private creditCoins(amount: number): void {
    this.save.coins = Math.min(Number.MAX_SAFE_INTEGER, this.save.coins + amount);
  }

  private creditBooster(kind: BoosterKind, n: number): void {
    this.save.boosters[kind] = Math.min(Number.MAX_SAFE_INTEGER, this.save.boosters[kind] + n);
  }

  private creditReward(reward: Reward): void {
    this.creditCoins(reward.coins);
    this.save.lives = Math.min(lives.max, this.save.lives + reward.lives);
    this.save.timeStock = Math.min(Number.MAX_SAFE_INTEGER, this.save.timeStock + reward.timeStock);
  }

  private dailyRewardOn(today: number): DailyReward {
    const { lastClaimDay, day: lastDay } = this.save.dailyReward;
    const canClaim = Number.isFinite(today) && (lastClaimDay === null || today > lastClaimDay);
    let day = 1;
    if (lastClaimDay !== null) {
      if (!canClaim) day = lastDay;
      else if (today === lastClaimDay + 1) day = lastDay % dailyReward.length + 1;
    }
    return {
      day,
      canClaim,
      nextClaimAt: canClaim || lastClaimDay === null ? null : localMidnight(lastClaimDay + 1),
      reward: { ...dailyReward[day - 1] },
    };
  }

  private utcDay(): number | null {
    const now = this.nowMs();
    if (!isTimestamp(now)) return null;
    const day = Math.floor(now / msPerDay);
    return Number.isSafeInteger(day) ? day : null;
  }

  private spinsLeft(day: number | null): number {
    if (day === null || (this.save.wheel.day !== null && day < this.save.wheel.day)) return 0;
    if (day !== this.save.wheel.day) return wheel.dailyLimit;
    return Math.max(0, wheel.dailyLimit - this.save.wheel.spinsUsed);
  }

  private persistSave(): void {
    if (this.saveWritable) writeSave(this.store, this.save);
  }
}

export function createMeta(store: SaveStore, nowMs: () => number = Date.now): MenuMeta {
  return new OfflineMeta(store, nowMs);
}
