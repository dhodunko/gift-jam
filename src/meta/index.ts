import type { SaveData } from "../shared/types";
import economy from "./economy.json";
import {
  INTERSTITIAL_KEY,
  INTERSTITIAL_PROMPT_KEY,
  SAVE_KEY,
  isLevelId,
  isTimestamp,
  normalizeInterstitial,
  normalizeSave,
  readRecord,
  writeRecord,
} from "./storage";
import type { InterstitialRecord, SaveStore } from "./storage";

export type { SaveStore } from "./storage";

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

interface Attempt {
  levelId: number;
  cleared: boolean;
  rewardedTimeUsed: boolean;
  pendingDouble: boolean;
  rewardedDoubleUsed: boolean;
  interstitialShown: boolean;
}

function hasInterstitialGap(last: InterstitialRecord | null, levelId: number, nowMs: number): boolean {
  const { levelGap, intervalMs } = economy.interstitial;
  return last === null
    || (levelId - last.levelId >= levelGap && nowMs - last.shownAtMs >= intervalMs);
}

class OfflineMeta implements Meta {
  private readonly save: SaveData;
  private readonly saveWritable: boolean;
  private readonly impressionWritable: boolean;
  private readonly promptWritable: boolean;
  private lastImpression: InterstitialRecord | null;
  private lastPrompt: InterstitialRecord | null;
  private attempt: Attempt | null = null;

  constructor(private readonly store: SaveStore) {
    const saveRecord = readRecord(store, SAVE_KEY);
    this.save = normalizeSave(saveRecord.data);
    this.saveWritable = saveRecord.writable;

    const impressionRecord = readRecord(store, INTERSTITIAL_KEY);
    this.lastImpression = normalizeInterstitial(impressionRecord.data);
    this.impressionWritable = impressionRecord.writable;

    const promptRecord = readRecord(store, INTERSTITIAL_PROMPT_KEY);
    this.lastPrompt = normalizeInterstitial(promptRecord.data);
    this.promptWritable = promptRecord.writable;
  }

  state(): SaveData {
    return {
      ...this.save,
      stars: [...this.save.stars],
      settings: { ...this.save.settings },
      firstClearRewarded: [...this.save.firstClearRewarded],
    };
  }

  catalog(): ShopItem[] {
    return economy.shop.map(item => ({ ...item }));
  }

  beginAttempt(levelId: number): void {
    this.attempt = null;
    if (!isLevelId(levelId) || levelId > this.save.unlockedLevel) return;
    this.attempt = {
      levelId,
      cleared: false,
      rewardedTimeUsed: false,
      pendingDouble: false,
      rewardedDoubleUsed: false,
      interstitialShown: false,
    };
  }

  clear(levelId: number): ClearReward {
    const attempt = this.attempt;
    if (!attempt || attempt.levelId !== levelId || attempt.cleared) {
      return { coins: 0, stars: 0, canDouble: false };
    }
    attempt.cleared = true;
    if (this.save.stars[levelId] !== 0) return { coins: 0, stars: 0, canDouble: false };

    const { coins, stars } = economy.firstClear;
    this.creditCoins(coins);
    this.save.stars[levelId] = stars;
    this.save.firstClearRewarded.push(levelId);
    this.save.firstClearRewarded.sort((a, b) => a - b);
    const next = Math.min(levelId + 1, economy.campaign.lastLevel);
    this.save.unlockedLevel = Math.max(next, this.save.unlockedLevel);
    attempt.pendingDouble = true;
    this.persistSave();
    return { coins, stars, canDouble: true };
  }

  setSettings(music: boolean, sfx: boolean): void {
    if (this.save.settings.music === music && this.save.settings.sfx === sfx) return;
    this.save.settings = { music, sfx };
    this.persistSave();
  }

  buyTime(): boolean {
    const attempt = this.attempt;
    if (!attempt || attempt.cleared || this.save.coins < economy.time.cost) return false;
    this.save.coins -= economy.time.cost;
    this.persistSave();
    return true;
  }

  purchase(id: string, confirmed: boolean, done: (granted: boolean) => void): void {
    const item = economy.shop.find(offer => offer.id === id);
    if (!confirmed || !item || (id === "starter" && this.save.starterPackBought)
      || (id === "noAds" && this.save.noAds)) {
      done(false);
      return;
    }
    if (id === "starter") this.save.starterPackBought = true;
    if (id === "noAds") this.save.noAds = true;
    this.creditCoins(item.coins);
    this.persistSave();
    done(true);
  }

  canAd(placement: string, levelId: number, nowMs: number): boolean {
    const attempt = this.attempt;
    if (!attempt || attempt.levelId !== levelId) return false;
    if (placement === "time") return !attempt.cleared && !attempt.rewardedTimeUsed;
    if (placement === "double") return attempt.cleared && attempt.pendingDouble;
    if (placement !== "interstitial" || !isTimestamp(nowMs)) return false;

    const { firstLevel } = economy.interstitial;
    if (!attempt.cleared || attempt.interstitialShown || this.save.noAds
      || attempt.rewardedTimeUsed || attempt.rewardedDoubleUsed
      || levelId < firstLevel || levelId >= economy.campaign.lastLevel) {
      return false;
    }
    return hasInterstitialGap(this.lastImpression, levelId, nowMs);
  }

  offerInterstitial(levelId: number, nowMs: number): boolean {
    if (!this.canAd("interstitial", levelId, nowMs) || !hasInterstitialGap(this.lastPrompt, levelId, nowMs)) {
      return false;
    }
    this.lastPrompt = { version: 1, levelId, shownAtMs: nowMs };
    if (this.promptWritable) writeRecord(this.store, INTERSTITIAL_PROMPT_KEY, this.lastPrompt);
    return true;
  }

  beginInterstitial(levelId: number, nowMs: number): boolean {
    const attempt = this.attempt;
    if (!attempt || !this.canAd("interstitial", levelId, nowMs)) return false;
    attempt.interstitialShown = true;
    this.lastImpression = { version: 1, levelId, shownAtMs: nowMs };
    if (this.impressionWritable) writeRecord(this.store, INTERSTITIAL_KEY, this.lastImpression);
    return true;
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

  private persistSave(): void {
    if (this.saveWritable) writeRecord(this.store, SAVE_KEY, this.save);
  }
}

export function createMeta(store: SaveStore): Meta {
  return new OfflineMeta(store);
}
