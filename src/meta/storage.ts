import { isLocale, type Locale } from "../i18n";
import uk from "../i18n/locales/uk.json";
import type { SaveData } from "../shared/types";
import economy from "./economy.json";
import menu from "./menu.json";

export const BOOSTER_KINDS = ["rocket", "freeze", "grinch"] as const;
export type BoosterKind = typeof BOOSTER_KINDS[number];
export type BoosterInventory = Record<BoosterKind, number>;

export interface SaveStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface MetaSaveData extends SaveData {
  comicSeen: boolean;
  bestStars: number[];
  lives: number;
  decorationPoints: number;
  placedDecorationStage: number;
  gameCompleted: boolean;
  timeStock: number;
  settings: SaveData["settings"] & { reduceMotion: boolean; locale: Locale | null };
  profile: { name: string; avatarIndex: number };
  wheel: { day: number | null; spinsUsed: number };
  dailyReward: { lastClaimDay: number | null; day: number };
  milestonesClaimed: number;
  boosters: BoosterInventory;
  boostersUnlocked: Record<BoosterKind, boolean>;
}

type StoredSave = Omit<MetaSaveData, "decorationPoints"> & { earnedDecorationPoints: number };

export const SAVE_KEY = "gift-jam/save/v1";
export const INTERSTITIAL_KEY = "gift-jam/interstitial/v1";
export const INTERSTITIAL_PROMPT_KEY = "gift-jam/interstitial-prompt/v1";
const VERSION = 1;
const { firstLevel, lastLevel } = economy.campaign;

export interface InterstitialRecord {
  version: 1;
  levelId: number | null;
  shownAtMs: number | null;
  finishedWithoutAd?: number;
}

export function isLevelId(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value)
    && value >= firstLevel && value <= lastLevel;
}

export function isTimestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function count(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

export function isAvatarIndex(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value < menu.profile.avatarCount;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function readRecord(store: SaveStore, key: string): {
  data: Record<string, unknown>;
  writable: boolean;
} {
  let raw: string | null;
  try {
    raw = store.getItem(key);
  } catch {
    // The saved version is unknown if storage cannot be read.
    return { data: {}, writable: false };
  }
  if (raw === null) return { data: {}, writable: true };

  let data: Record<string, unknown>;
  try {
    data = asRecord(JSON.parse(raw));
  } catch {
    return { data: {}, writable: true };
  }
  if (typeof data.version === "number" && data.version > VERSION) {
    return { data: {}, writable: false };
  }
  return { data, writable: true };
}

export function writeRecord(
  store: SaveStore,
  key: string,
  data: StoredSave | InterstitialRecord,
): void {
  try {
    store.setItem(key, JSON.stringify(data));
  } catch {
    // Keep the committed session state when storage is denied or full.
  }
}

export function writeSave(store: SaveStore, save: MetaSaveData): void {
  const { decorationPoints, ...fields } = save;
  writeRecord(store, SAVE_KEY, { ...fields, earnedDecorationPoints: decorationPoints });
}

export function normalizeSave(data: Record<string, unknown>): MetaSaveData {
  const stars = Array<number>(lastLevel + 1).fill(0);
  const bestStars = Array<number>(lastLevel + 1).fill(0);
  const savedStars = Array.isArray(data.stars) ? data.stars : [];
  const savedBestStars = Array.isArray(data.bestStars) ? data.bestStars : [];
  const savedClears = Array.isArray(data.firstClearRewarded) ? data.firstClearRewarded : [];
  for (const id of savedClears) {
    if (isLevelId(id)) stars[id] = economy.firstClear.stars;
  }

  let unlockedLevel = typeof data.unlockedLevel === "number" && Number.isInteger(data.unlockedLevel)
    ? Math.min(lastLevel, Math.max(firstLevel, data.unlockedLevel))
    : firstLevel;
  const firstClearRewarded: number[] = [];
  for (let id = firstLevel; id <= lastLevel; id++) {
    const best = count(savedBestStars[id], 0);
    if (best <= 3) bestStars[id] = best;
    if (savedStars[id] === economy.firstClear.stars) stars[id] = economy.firstClear.stars;
    if (stars[id] === 0) continue;
    firstClearRewarded.push(id);
    unlockedLevel = Math.max(unlockedLevel, Math.min(lastLevel, id + 1));
  }

  const settings = asRecord(data.settings);
  const profile = asRecord(data.profile);
  const wheel = asRecord(data.wheel);
  const day = count(wheel.day, -1);
  const avatarIndex = count(profile.avatarIndex, menu.profile.defaultAvatarIndex);
  const { lives, decoration, dailyReward, milestones } = economy.demoBalance;
  const stock = asRecord(data.boosters);
  const unlocked = asRecord(data.boostersUnlocked);
  const boosters: BoosterInventory = { rocket: 0, freeze: 0, grinch: 0 };
  const boostersUnlocked = { rocket: false, freeze: false, grinch: false };
  for (const kind of BOOSTER_KINDS) {
    boosters[kind] = count(stock[kind], 0);
    boostersUnlocked[kind] = unlocked[kind] === true;
  }
  const savedDaily = asRecord(data.dailyReward);
  const streakDay = count(savedDaily.day, 0);
  const savedClaimDay = savedDaily.lastClaimDay;
  const lastClaimDay = typeof savedClaimDay === "number" && Number.isInteger(savedClaimDay)
    && savedClaimDay >= -1 && savedClaimDay <= 100_000_000
    && streakDay >= 1 && streakDay <= dailyReward.length ? savedClaimDay : null;
  const legacyPoints = count(data.decorationPoints, -1);
  const savedPoints = count(data.earnedDecorationPoints, -1);
  const decorationPoints = legacyPoints >= 0 ? legacyPoints
    : savedPoints >= 0 ? savedPoints : firstClearRewarded.length * economy.firstClear.decorationPoints;
  const earnedStage = Math.min(decoration.maxStage, Math.floor(decorationPoints / decoration.pointsPerStage));
  // The old cheat panel wrote decorationPoints as a direct tree stage override.
  // Before placement was saved, the menu only displayed tree stages.
  const previousStage = savedPoints < 0 ? Math.min(earnedStage, decoration.treeStage) : 0;
  const placedDecorationStage = legacyPoints >= 0 && savedPoints >= 0
    ? Math.min(earnedStage, decoration.treeStage) : Math.min(earnedStage, count(data.placedDecorationStage, previousStage));
  return {
    version: VERSION,
    comicSeen: data.comicSeen === true,
    unlockedLevel,
    stars,
    bestStars,
    coins: count(data.coins, economy.initial.coins),
    noAds: data.noAds === true,
    starterPackBought: data.starterPackBought === true,
    settings: {
      music: typeof settings.music === "boolean" ? settings.music : economy.initial.music,
      sfx: typeof settings.sfx === "boolean" ? settings.sfx : economy.initial.sfx,
      locale: isLocale(settings.locale) ? settings.locale : null,
      reduceMotion: typeof settings.reduceMotion === "boolean" ? settings.reduceMotion : economy.initial.reduceMotion,
    },
    firstClearRewarded,
    lives: Math.min(lives.max, count(data.lives, lives.initial)),
    decorationPoints,
    placedDecorationStage,
    gameCompleted: stars[lastLevel] > 0,
    timeStock: count(data.timeStock, 0),
    profile: {
      name: (typeof profile.name === "string" && profile.name.trim()) || uk["profile.player"],
      avatarIndex: isAvatarIndex(avatarIndex) ? avatarIndex : menu.profile.defaultAvatarIndex,
    },
    wheel: { day: day < 0 ? null : day, spinsUsed: day < 0 ? 0 : count(wheel.spinsUsed, 0) },
    dailyReward: { lastClaimDay, day: lastClaimDay === null ? 0 : streakDay },
    boosters,
    boostersUnlocked,
    milestonesClaimed: Math.min(Math.floor(firstClearRewarded.length / milestones.span), count(data.milestonesClaimed, 0)),
  };
}

export function normalizeInterstitial(data: Record<string, unknown>, nowMs: number): InterstitialRecord {
  const { levelId, shownAtMs } = data;
  return {
    version: VERSION,
    levelId: data.version === VERSION && isLevelId(levelId) ? levelId : null,
    shownAtMs: data.version === VERSION && isTimestamp(shownAtMs)
      ? Math.min(shownAtMs, nowMs) : null,
  };
}

export function normalizeInterstitialCount(data: Record<string, unknown>): number {
  return data.version === VERSION
    ? Math.min(count(data.finishedWithoutAd, 0), economy.interstitial.maxAttemptsBetween) : 0;
}
