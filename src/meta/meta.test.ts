import { describe, expect, it, vi } from "vitest";
import { CoinPurchaseResult, createMeta, type MenuMeta, type SaveStore } from "./index";

const SAVE_KEY = "gift-jam/save/v1";
const INTERSTITIAL_KEY = "gift-jam/interstitial/v1";
const INTERSTITIAL_PROMPT_KEY = "gift-jam/interstitial-prompt/v1";
const NO_REWARD = { coins: 0, stars: 0, canDouble: false, decorationPoints: 0 };
const FIRST_REWARD = { coins: 50, stars: 1, canDouble: true, decorationPoints: 1 };

function memoryStore(entries: Record<string, string> = {}) {
  const values = new Map(Object.entries(entries));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => { values.set(key, value); }),
  };
}

function campaignStore() {
  return memoryStore({ [SAVE_KEY]: JSON.stringify({ version: 1, unlockedLevel: 30 }) });
}

function complete(meta: MenuMeta, levelId: number) {
  meta.beginAttempt(levelId);
  return meta.clear(levelId);
}

function finish(meta: MenuMeta, placement: string, levelId: number, completed = true) {
  const done = vi.fn();
  meta.finishAd(placement, levelId, 0, completed, done);
  expect(done).toHaveBeenCalledTimes(1);
  return done.mock.calls[0][0];
}

describe("save", () => {
  it("defaults legacy saves to an unseen comic and records completion only once", () => {
    const store = memoryStore({ [SAVE_KEY]: JSON.stringify({ version: 1, coins: 810, unlockedLevel: 7 }) });
    const meta = createMeta(store);
    expect(meta.state().comicSeen).toBe(false);
    store.setItem.mockClear();

    meta.markComicSeen();
    meta.markComicSeen();

    expect(store.setItem).toHaveBeenCalledTimes(1);
    expect(createMeta(store).state()).toMatchObject({ comicSeen: true, coins: 810, unlockedLevel: 7 });
  });

  it("starts fresh and persists committed progress and settings", () => {
    const store = memoryStore();
    const meta = createMeta(store);
    expect(meta.state()).toEqual({
      version: 1,
      comicSeen: false,
      unlockedLevel: 1,
      stars: Array(31).fill(0),
      bestStars: Array(31).fill(0),
      coins: 200,
      noAds: false,
      starterPackBought: false,
      settings: { music: true, sfx: true, reduceMotion: false, locale: null },
      firstClearRewarded: [],
      lives: 5,
      decorationPoints: 0,
      placedDecorationStage: 0,
      gameCompleted: false,
      timeStock: 0,
      profile: { name: "Гравець", avatarIndex: 0 },
      wheel: { day: null, spinsUsed: 0 },
      dailyReward: { lastClaimDay: null, day: 0 },
      boosters: { rocket: 0, freeze: 0, grinch: 0 },
      boostersUnlocked: { rocket: false, freeze: false, grinch: false },
      milestonesClaimed: 0,
    });

    expect(complete(meta, 1)).toEqual(FIRST_REWARD);
    expect(createMeta(store).state()).toEqual(meta.state());
    meta.setSettings(false, true);
    const reloaded = createMeta(store);
    expect(reloaded.state()).toEqual(meta.state());
    expect(reloaded.state().settings).toEqual({ music: false, sfx: true, reduceMotion: false, locale: null });
    expect(reloaded.state().coins).toBe(250);
    expect(reloaded.state().unlockedLevel).toBe(2);
    expect(reloaded.state().stars[1]).toBe(1);
  });

  it("repairs partial data field by field and reconciles both clear records", () => {
    const store = memoryStore({
      [SAVE_KEY]: JSON.stringify({
        unlockedLevel: -10,
        coins: 0,
        noAds: "true",
        starterPackBought: true,
        settings: { music: false, sfx: 0 },
        stars: [1, 1, 2, 1, "1"],
        firstClearRewarded: [2, 2, -1, 0, 31, "4", null],
      }),
    });
    const meta = createMeta(store);
    expect(meta.state()).toMatchObject({
      version: 1,
      unlockedLevel: 4,
      coins: 0,
      noAds: false,
      starterPackBought: true,
      settings: { music: false, sfx: true },
      firstClearRewarded: [1, 2, 3],
    });
    expect(meta.state().stars).toEqual([0, 1, 1, 1, ...Array(27).fill(0)]);
    expect(complete(meta, 2)).toEqual(NO_REWARD);
    expect(meta.state().coins).toBe(0);
  });

  it("falls back for malformed data and keeps a valid unlock when other fields are bad", () => {
    const corrupt = memoryStore({ [SAVE_KEY]: "{bad", [INTERSTITIAL_KEY]: "[]" });
    const meta = createMeta(corrupt);
    expect(meta.state()).toEqual(createMeta(memoryStore()).state());
    expect(complete(meta, 1)).toEqual(FIRST_REWARD);
    expect(createMeta(corrupt).state().coins).toBe(250);

    const partial = memoryStore({ [SAVE_KEY]: '{"version":1,"coins":-1,"unlockedLevel":48}' });
    expect(createMeta(partial).state()).toMatchObject({ coins: 200, unlockedLevel: 30 });
  });

  it("keeps future records intact while allowing session transactions", () => {
    const future = '{"version":2,"coins":90000}';
    const futureImpression = '{"version":2,"levelId":25,"shownAtMs":100}';
    const store = memoryStore({ [SAVE_KEY]: future, [INTERSTITIAL_KEY]: futureImpression });
    const meta = createMeta(store);
    expect(meta.state().coins).toBe(200);
    for (let id = 1; id <= 8; id++) complete(meta, id);
    expect(meta.beginInterstitial(8, 0)).toBe(true);
    expect(meta.state().coins).toBe(600);
    expect(store.getItem(SAVE_KEY)).toBe(future);
    expect(store.getItem(INTERSTITIAL_KEY)).toBe(futureImpression);
    expect(store.setItem).not.toHaveBeenCalled();
  });

  it("works with denied reads and writes, and with quota failures after a valid read", () => {
    const denied: SaveStore = {
      getItem() { throw new Error("denied"); },
      setItem() { throw new Error("denied"); },
    };
    expect(complete(createMeta(denied), 1)).toEqual(FIRST_REWARD);
    const store = campaignStore();
    store.setItem.mockImplementation(() => { throw new Error("full"); });
    const meta = createMeta(store);
    expect(complete(meta, 7)).toEqual(FIRST_REWARD);
    expect(complete(meta, 7)).toEqual(NO_REWARD);
    expect(meta.beginInterstitial(7, 0)).toBe(true);
    expect(meta.beginInterstitial(7, 120000)).toBe(false);
    expect(meta.state().coins).toBe(250);
    expect(createMeta(store).state().coins).toBe(200);
  });

  it("returns detached snapshots and catalog items", () => {
    const meta = createMeta(memoryStore());
    complete(meta, 1);
    const snapshot = meta.state();
    snapshot.coins = 0;
    snapshot.stars[1] = 0;
    snapshot.firstClearRewarded.length = 0;
    snapshot.settings.music = false;
    snapshot.profile.name = "Changed";
    snapshot.wheel.spinsUsed = 5;
    const catalog = meta.catalog();
    catalog[0].coins = 0;
    catalog.pop();
    expect(meta.state()).toMatchObject({
      coins: 250, firstClearRewarded: [1], settings: { music: true },
      profile: { name: "Гравець" }, wheel: { spinsUsed: 0 },
    });
    expect(meta.state().stars[1]).toBe(1);
    expect(meta.catalog().map(item => item.coins)).toEqual([500, 1200, 3000, 7000, 500, 0, 0, 0]);
  });
});

describe("best win stars", () => {
  it("commits a rating with the clear and only improves it on a valid replay", () => {
    const store = memoryStore();
    const meta = createMeta(store);
    meta.beginAttempt(1);
    store.setItem.mockClear();
    expect(meta.clear(1, 2)).toEqual(FIRST_REWARD);
    expect(store.setItem).toHaveBeenCalledTimes(1);
    expect(meta.clear(1, 3)).toEqual(NO_REWARD);
    expect(createMeta(store).getStars(1)).toBe(2);
    meta.beginAttempt(1);
    expect(meta.clear(1, 3)).toEqual(NO_REWARD);
    expect(createMeta(store).getStars(1)).toBe(3);
  });

  it("keeps each level's maximum across save reloads without changing first-clear stars", () => {
    const store = memoryStore();
    const meta = createMeta(store);
    expect(complete(meta, 1)).toEqual(FIRST_REWARD);
    meta.setStars(1, 2);
    meta.setStars(1, 1);
    meta.setStars(2, 1);
    const reloaded = createMeta(store);
    expect(reloaded.getStars(1)).toBe(2);
    expect(reloaded.getStars(2)).toBe(1);
    reloaded.setStars(1, 3);
    expect(createMeta(store).getStars(1)).toBe(3);
    expect(reloaded.profile().stars).toBe(1);
  });

  it("defaults legacy levels to zero and rejects invalid ratings and IDs", () => {
    const store = memoryStore({ [SAVE_KEY]: JSON.stringify({ version: 1, firstClearRewarded: [1] }) });
    const meta = createMeta(store);
    expect(meta.getStars(1)).toBe(0);
    for (const stars of [-1, 0, 1.5, 4, NaN]) meta.setStars(1, stars);
    for (const level of [0, 31, 1.5]) {
      meta.setStars(level, 3);
      expect(meta.getStars(level)).toBe(0);
    }
    expect(createMeta(store).getStars(1)).toBe(0);
    expect(meta.state().firstClearRewarded).toEqual([1]);
  });
});

describe("progression and shop", () => {
  it("only clears the active unlocked level and awards each first clear once", () => {
    const store = memoryStore();
    const meta = createMeta(store);
    expect(meta.clear(1)).toEqual(NO_REWARD);
    meta.beginAttempt(2);
    expect(meta.clear(2)).toEqual(NO_REWARD);
    meta.beginAttempt(1);
    expect(meta.clear(2)).toEqual(NO_REWARD);
    expect(meta.clear(1)).toEqual(FIRST_REWARD);
    expect(meta.clear(1)).toEqual(NO_REWARD);
    expect(meta.canAd("double", 1, 0)).toBe(true);
    expect(complete(meta, 1)).toEqual(NO_REWARD);
    expect(meta.canAd("double", 1, 0)).toBe(false);
    expect(complete(createMeta(store), 1)).toEqual(NO_REWARD);
    expect(createMeta(store).state().coins).toBe(250);
  });

  it("caps campaign unlocks and stars at level 30", () => {
    const store = campaignStore();
    const meta = createMeta(store);
    for (const invalid of [0, -1, 1.5, 31, NaN, Infinity]) {
      expect(complete(meta, invalid)).toEqual(NO_REWARD);
    }
    expect(complete(meta, 30)).toEqual(FIRST_REWARD);
    expect(createMeta(store).state()).toMatchObject({ unlockedLevel: 30, firstClearRewarded: [30] });
    expect(meta.state().stars).toHaveLength(31);
    expect(meta.state().stars[30]).toBe(1);
  });

  it("charges 100 for the legacy paid time grant once per uncleared attempt", () => {
    const store = campaignStore();
    const meta = createMeta(store);
    expect(meta.buyTime()).toBe(false);
    meta.beginAttempt(2);
    expect(meta.buyTime()).toBe(true);
    expect(meta.canAd("time", 2, 0)).toBe(false);
    expect(meta.buyTime()).toBe(false);
    expect(meta.state().coins).toBe(100);
    expect(meta.buyTime()).toBe(false);
    expect(meta.clear(2)).toEqual(FIRST_REWARD);
    expect(createMeta(store).state().coins).toBe(150);
    meta.purchase("coinsSmall", true, vi.fn());
    expect(meta.buyTime()).toBe(false);
    expect(createMeta(store).state().coins).toBe(650);
  });

  it("confirms each catalog purchase synchronously and persists ownership with credit", () => {
    const store = memoryStore();
    const meta = createMeta(store);
    function purchase(id: string, confirmed: boolean, expected: boolean, coins: number) {
      const done = vi.fn((granted: boolean) => {
        expect(granted).toBe(expected);
        expect(createMeta(store).state()).toEqual(meta.state());
        expect(meta.state().coins).toBe(coins);
      });
      meta.purchase(id, confirmed, done);
      expect(done).toHaveBeenCalledExactlyOnceWith(expected);
    }

    expect(meta.catalog().map(item => [item.id, item.priceUsdCents, item.costCoins])).toEqual([
      ["coinsSmall", 99, null], ["coinsMedium", 199, null], ["coinsLarge", 499, null],
      ["coinsExtraLarge", 999, null], ["starter", 299, null], ["noAds", 399, null],
      ["lives", null, 100], ["time", null, 100],
    ]);
    expect(meta.catalog().filter(item => item.bonusPercent)).toMatchObject([{ id: "coinsLarge", bonusPercent: 50 }]);
    purchase("coinsSmall", false, false, 200);
    purchase("starter", false, false, 200);
    purchase("noAds", false, false, 200);
    expect(meta.state()).toMatchObject({ starterPackBought: false, noAds: false, timeStock: 0 });
    purchase("coinsSmall", true, true, 700);
    purchase("coinsSmall", true, true, 1200);
    purchase("coinsMedium", true, true, 2400);
    purchase("coinsLarge", true, true, 5400);
    purchase("coinsExtraLarge", true, true, 12400);
    purchase("bonus", true, false, 12400);

    expect(meta.finalizeLoss(meta.beginAttempt(1)!)).toBe(true);
    expect(meta.buyTimeStock()).toBe(CoinPurchaseResult.Purchased);
    expect(meta.state()).toMatchObject({ lives: 4, timeStock: 1 });
    purchase("starter", true, true, 12800);
    purchase("starter", true, false, 12800);
    purchase("noAds", true, true, 12800);
    purchase("noAds", true, false, 12800);
    const reloaded = createMeta(store);
    expect(reloaded.state()).toMatchObject({ coins: 12800, lives: 5, timeStock: 4, starterPackBought: true, noAds: true });
    expect(reloaded.catalog().find(item => item.id === "starter")?.purchased).toBe(true);
    expect(reloaded.catalog().find(item => item.id === "noAds")?.purchased).toBe(true);
    const done = vi.fn();
    reloaded.purchase("starter", true, done);
    reloaded.purchase("noAds", true, done);
    expect(done.mock.calls).toEqual([[false], [false]]);
  });
});

describe("rewarded ads", () => {
  it("allows rewarded time once per attempt and shares the allowance with paid time", () => {
    const store = campaignStore();
    const meta = createMeta(store);
    expect(finish(meta, "time", 2)).toBe(false);
    meta.beginAttempt(2);
    expect(finish(meta, "time", 1)).toBe(false);
    expect(finish(meta, "time", 2, false)).toBe(false);
    expect(meta.canAd("time", 2, 0)).toBe(true);
    const done = vi.fn(() => {
      expect(meta.canAd("time", 2, 0)).toBe(false);
      expect(finish(meta, "time", 2)).toBe(false);
    });
    meta.finishAd("time", 2, 0, true, done);
    expect(done).toHaveBeenCalledExactlyOnceWith(true);
    expect(meta.state().coins).toBe(200);
    expect(meta.buyTime()).toBe(false);
    meta.beginAttempt(2);
    expect(finish(meta, "time", 2)).toBe(true);
    expect(meta.clear(2)).toEqual(FIRST_REWARD);
    expect(finish(meta, "time", 2)).toBe(false);
    expect(createMeta(store).state().coins).toBe(250);
  });

  it("grants only the extra first-clear coins once and persists before callback", () => {
    const store = memoryStore();
    const meta = createMeta(store);
    meta.beginAttempt(1);
    expect(finish(meta, "double", 1)).toBe(false);
    meta.clear(1);
    expect(finish(meta, "double", 1, false)).toBe(false);
    expect(meta.canAd("double", 1, 0)).toBe(true);
    const done = vi.fn(() => {
      expect(finish(meta, "double", 1)).toBe(false);
      expect(createMeta(store).state()).toMatchObject({ coins: 300, firstClearRewarded: [1] });
    });
    meta.finishAd("double", 1, 0, true, done);
    expect(done).toHaveBeenCalledExactlyOnceWith(true);
    expect(meta.state().stars.reduce((sum, star) => sum + star, 0)).toBe(1);
    expect(complete(meta, 1)).toEqual(NO_REWARD);
    expect(finish(meta, "double", 1)).toBe(false);
  });

  it("forfeits an unclaimed double on attempt change and reload", () => {
    const store = memoryStore();
    const meta = createMeta(store);
    complete(meta, 1);
    const reloaded = createMeta(store);
    expect(complete(reloaded, 1)).toEqual(NO_REWARD);
    expect(finish(reloaded, "double", 1)).toBe(false);
    meta.beginAttempt(2);
    expect(finish(meta, "double", 1)).toBe(false);
    expect(finish(meta, "unknown", 2)).toBe(false);
    expect(createMeta(store).state().coins).toBe(250);
  });
});

describe("interstitial ads", () => {
  function settleLoss(meta: MenuMeta, levelId: number, now: number): boolean {
    const attemptId = meta.beginAttempt(levelId)!;
    const offered = meta.offerLossInterstitial(levelId, now);
    expect(meta.finalizeLoss(attemptId)).toBe(true);
    expect(meta.finalizeLoss(attemptId)).toBe(false);
    return offered && meta.beginLossInterstitial(attemptId, now);
  }

  function readyStore() {
    const store = campaignStore();
    const meta = createMeta(store);
    complete(meta, 7);
    complete(meta, 7);
    return store;
  }

  it.each([6, 7, 29, 30])("checks both placements at level %s when the counter is full", levelId => {
    const eligible = levelId >= 7 && levelId < 30;
    const win = createMeta(readyStore());
    win.beginAttempt(levelId);
    expect(win.beginInterstitial(levelId, 0)).toBe(false);
    win.clear(levelId);
    expect(win.offerInterstitial(levelId, 0)).toBe(eligible);
    expect(win.beginInterstitial(levelId, 0)).toBe(eligible);

    expect(settleLoss(createMeta(readyStore()), levelId, 0)).toBe(eligible);
  });

  it.each(["win", "loss"])("shows on the second finish across reloads when the first was a %s", first => {
    const store = campaignStore();
    const meta = createMeta(store);
    complete(meta, 6);
    expect(meta.offerInterstitial(6, 0)).toBe(false);
    expect(settleLoss(meta, 6, 0)).toBe(false);

    if (first === "win") {
      complete(meta, 7);
      meta.clear(7);
      expect(meta.offerInterstitial(7, 0)).toBe(false);
    } else {
      expect(settleLoss(meta, 7, 0)).toBe(false);
    }

    const reloaded = createMeta(store);
    expect(JSON.parse(store.getItem(INTERSTITIAL_KEY)!)).toMatchObject({ finishedWithoutAd: 1 });
    if (first === "win") {
      expect(settleLoss(reloaded, 7, 0)).toBe(true);
    } else {
      complete(reloaded, 7);
      expect(reloaded.offerInterstitial(7, 0)).toBe(true);
      expect(reloaded.beginInterstitial(7, 0)).toBe(true);
    }
    expect(JSON.parse(store.getItem(INTERSTITIAL_KEY)!)).toMatchObject({ finishedWithoutAd: 0 });
  });

  it("requires two misses after an impression and shares the cooldown in both directions", () => {
    const store = readyStore();
    const meta = createMeta(store);
    complete(meta, 7);
    expect(meta.offerInterstitial(7, 1000)).toBe(true);
    expect(meta.beginInterstitial(7, 2000)).toBe(true);
    expect(meta.beginInterstitial(7, 122000)).toBe(false);

    const afterWin = createMeta(store);
    expect(settleLoss(afterWin, 7, 121000)).toBe(false);
    expect(settleLoss(afterWin, 7, 121500)).toBe(false);
    expect(settleLoss(afterWin, 7, 121999)).toBe(false);
    expect(settleLoss(afterWin, 7, 122000)).toBe(true);

    const afterLoss = createMeta(store);
    complete(afterLoss, 7);
    expect(afterLoss.offerInterstitial(7, 242000)).toBe(false);
    complete(afterLoss, 7);
    expect(afterLoss.offerInterstitial(7, 242000)).toBe(false);
    complete(afterLoss, 7);
    expect(afterLoss.offerInterstitial(7, 241999)).toBe(false);
    expect(afterLoss.offerInterstitial(7, 242000)).toBe(true);
    expect(afterLoss.offerInterstitial(7, 242000)).toBe(false);
    expect(afterLoss.beginInterstitial(7, 242000)).toBe(true);
  });

  it("keeps an unshown prompt out of impression history and honors its cooldown", () => {
    const store = readyStore();
    const meta = createMeta(store);
    complete(meta, 7);
    expect(meta.offerInterstitial(7, 0)).toBe(true);
    expect(JSON.parse(store.getItem(INTERSTITIAL_KEY)!)).toMatchObject({ shownAtMs: null, finishedWithoutAd: 2 });
    const reloaded = createMeta(store);
    expect(settleLoss(reloaded, 7, 119999)).toBe(false);
    expect(settleLoss(reloaded, 7, 120000)).toBe(true);
  });

  it.each([INTERSTITIAL_KEY, INTERSTITIAL_PROMPT_KEY])("repairs a future timestamp in %s across reloads", key => {
    const store = readyStore();
    store.setItem(key, JSON.stringify({
      version: 1, levelId: 6, shownAtMs: Number.MAX_VALUE, finishedWithoutAd: "bad",
    }));
    const meta = createMeta(store, () => 1000);
    expect(JSON.parse(store.getItem(key)!)).toMatchObject({ shownAtMs: 1000 });
    complete(meta, 7);
    expect(meta.offerInterstitial(7, 120999)).toBe(false);
    const reloaded = createMeta(store, () => 121000);
    complete(reloaded, 7);
    expect(reloaded.offerInterstitial(7, 120999)).toBe(false);
    complete(reloaded, 7);
    expect(reloaded.offerInterstitial(7, 121000)).toBe(true);
  });

  it.each(["time", "double"])("suppresses a win after a completed %s reward", placement => {
    const meta = createMeta(readyStore());
    meta.beginAttempt(8);
    if (placement === "time") expect(finish(meta, "time", 8)).toBe(true);
    meta.clear(8);
    if (placement === "double") {
      expect(finish(meta, "double", 8, false)).toBe(false);
      expect(meta.offerInterstitial(8, 0)).toBe(true);
      expect(finish(meta, "double", 8)).toBe(true);
    }
    expect(meta.beginInterstitial(8, 0)).toBe(false);
    complete(meta, 8);
    expect(meta.beginInterstitial(8, 120000)).toBe(true);
  });

  it.each(["rewarded", "skipped", "coins", "stock"])("checks loss eligibility after %s time", source => {
    const meta = createMeta(readyStore());
    const attemptId = meta.beginAttempt(7)!;
    if (source === "coins") expect(meta.buyTime()).toBe(true);
    else if (source === "stock") {
      expect(meta.buyTimeStock()).toBe(CoinPurchaseResult.Purchased);
      expect(meta.useTimeStock(attemptId)).toBe(30);
    } else {
      expect(finish(meta, "time", 7, source === "rewarded")).toBe(source === "rewarded");
    }
    const eligible = source !== "rewarded";
    expect(meta.offerLossInterstitial(7, 0)).toBe(eligible);
    expect(meta.beginLossInterstitial(attemptId, 0)).toBe(false);
    expect(meta.finalizeLoss(attemptId)).toBe(true);
    expect(meta.beginLossInterstitial(attemptId, 0)).toBe(eligible);
    expect(meta.beginLossInterstitial(attemptId, 120000)).toBe(false);
  });

  it("rechecks No Ads before showing and preserves rewarded eligibility", () => {
    const store = readyStore();
    const meta = createMeta(store);
    complete(meta, 8);
    expect(meta.offerInterstitial(8, 0)).toBe(true);
    meta.purchase("noAds", true, vi.fn());
    expect(meta.beginInterstitial(8, 0)).toBe(false);
    expect(finish(meta, "double", 8)).toBe(true);

    const reloaded = createMeta(store);
    reloaded.beginAttempt(7);
    expect(reloaded.canAd("time", 7, 0)).toBe(true);
    expect(reloaded.offerLossInterstitial(7, 120000)).toBe(false);
    complete(reloaded, 9);
    expect(reloaded.offerInterstitial(9, 120000)).toBe(false);
  });
});

describe("menu progression", () => {
  it("migrates a v1 save with historical clears, ownership and settings intact", () => {
    const store = memoryStore({ [SAVE_KEY]: JSON.stringify({
      version: 1, unlockedLevel: 30, coins: 75, noAds: true,
      firstClearRewarded: [1, 2, 3, 4, 5, 30],
      settings: { music: false, sfx: false },
    }) });
    const meta = createMeta(store);
    expect(meta.state()).toMatchObject({
      version: 1, coins: 75, noAds: true, lives: 5, decorationPoints: 6, timeStock: 0,
      gameCompleted: true, settings: { music: false, sfx: false, reduceMotion: false, locale: null },
      profile: { name: "Гравець", avatarIndex: 0 }, wheel: { day: null, spinsUsed: 0 },
    });
    expect(meta.currentLevel()).toBeNull();
    expect(meta.decoration()).toMatchObject({ stage: 1, pendingStage: null, progressToNext: { have: 1, need: 5 } });
    expect(meta.catalog().find(item => item.id === "noAds")?.purchased).toBe(true);
    meta.setReduceMotion(true);
    expect(createMeta(store).state()).toEqual(meta.state());
  });

  it("earns one point per first clear and places each funded stage only on request", () => {
    const store = memoryStore();
    let meta = createMeta(store);
    expect(meta.decoration()).toEqual({
      points: 0, stage: 0, pendingStage: null, progressToNext: { have: 0, need: 5 }, completedLabel: null,
    });
    for (let id = 1; id <= 30; id++) {
      expect(meta.currentLevel()).toBe(id);
      expect(complete(meta, id)).toEqual(FIRST_REWARD);
      expect(meta.clear(id)).toEqual(NO_REWARD);
      meta = createMeta(store);
      const stage = Math.floor(id / 5);
      const pending = id % 5 === 0;
      expect(meta.decoration().stage).toBe(pending ? stage - 1 : stage);
      expect(meta.decoration().pendingStage).toBe(pending ? stage : null);
      expect(meta.canPlaceDecoration()).toBe(pending);
      if (pending) expect(meta.decoration().progressToNext).toEqual({ have: 5, need: 5 });
      expect(meta.placeDecoration()).toBe(pending ? stage : null);
      expect(meta.placeDecoration()).toBeNull();
      meta = createMeta(store);
      expect(meta.decoration()).toEqual({
        points: id, stage, pendingStage: null,
        progressToNext: { have: id % 5, need: 5 },
        completedLabel: null,
      });
    }
    expect(meta.currentLevel()).toBeNull();
    expect(meta.state()).toMatchObject({ unlockedLevel: 30, gameCompleted: true, coins: 1700, lives: 5 });
    expect(meta.canPlay()).toBe(false);
    expect(meta.beginAttempt(31)).toBeNull();
    expect(meta.beginAttempt(30)).toBeNull();
  });

  it("migrates banked points above the placed stage and spends one stage at a time", () => {
    const store = memoryStore({ [SAVE_KEY]: JSON.stringify({
      version: 1, decorationPoints: 18, placedDecorationStage: 1,
    }) });
    const meta = createMeta(store);
    expect(meta.decoration()).toMatchObject({ stage: 1, pendingStage: 2, progressToNext: { have: 5, need: 5 } });
    expect(meta.placeDecoration()).toBe(2);
    const reloaded = createMeta(store);
    expect(reloaded.decoration()).toMatchObject({ stage: 2, pendingStage: 3, progressToNext: { have: 5, need: 5 } });
    expect(reloaded.placeDecoration()).toBe(3);
    expect(reloaded.decoration()).toMatchObject({ stage: 3, pendingStage: null, progressToNext: { have: 3, need: 5 } });
  });

  it.each([
    { version: 1, decorationPoints: 41 },
    { version: 1, earnedDecorationPoints: 41, placedDecorationStage: 4 },
    { version: 1, earnedDecorationPoints: 20, placedDecorationStage: 2, decorationPoints: 41 },
  ])("preserves the placed tree and unlocks banked furniture one stage at a time (%j)", save => {
    const store = memoryStore({ [SAVE_KEY]: JSON.stringify(save) });
    let meta = createMeta(store);
    for (let stage = 4; stage < 8; stage++) {
      expect(meta.decoration()).toEqual({
        points: 41, stage, pendingStage: stage + 1, progressToNext: { have: 5, need: 5 }, completedLabel: null,
      });
      expect(meta.placeDecoration()).toBe(stage + 1);
      meta = createMeta(store);
    }
    expect(meta.decoration()).toEqual({
      points: 41, stage: 8, pendingStage: null, progressToNext: { have: 0, need: 0 },
      completedLabel: "Tree decorated!",
    });
    expect(meta.canPlaceDecoration()).toBe(false);
    expect(meta.placeDecoration()).toBeNull();
  });

  it("loads direct furniture cheat stages and a decoration reset", () => {
    const store = memoryStore();
    for (const stage of [5, 6, 7, 8, 0]) {
      store.setItem(SAVE_KEY, JSON.stringify({ version: 1, earnedDecorationPoints: stage * 5, placedDecorationStage: stage }));
      expect(createMeta(store).decoration()).toMatchObject({ stage, points: stage * 5, pendingStage: null });
    }
  });

  it("keeps the tree cheats working even when the requested stage costs the current total", () => {
    const store = memoryStore();
    const meta = createMeta(store);
    for (let id = 1; id <= 5; id++) complete(meta, id);
    expect(meta.decoration().pendingStage).toBe(1);
    for (const stage of [1, 4, 0]) {
      const saved = JSON.parse(store.getItem(SAVE_KEY)!);
      store.setItem(SAVE_KEY, JSON.stringify({ ...saved, decorationPoints: stage * 5 }));
      expect(createMeta(store).decoration()).toMatchObject({ stage, points: stage * 5, pendingStage: null });
      expect(JSON.parse(store.getItem(SAVE_KEY)!)).not.toHaveProperty("decorationPoints");
    }
  });

  it("reports configured difficulty with localized labels and distinct symbols", () => {
    const meta = createMeta(memoryStore());
    expect(meta.difficulty(1)).toEqual({ difficulty: "normal", label: "Normal", symbol: "•" });
    for (const id of [10, 15, 20, 25]) {
      expect(meta.difficulty(id)).toEqual({ difficulty: "hard", label: "Hard", symbol: "!" });
    }
    expect(meta.difficulty(30)).toEqual({ difficulty: "very_hard", label: "Very hard", symbol: "!!" });
    expect(meta.difficulty(31)).toBeNull();
  });

  it("charges one life only on final loss and gates launches at zero after reload", () => {
    const store = memoryStore();
    const meta = createMeta(store);
    expect(meta.maxLives()).toBe(5);
    expect(meta.buyLives()).toBe(CoinPurchaseResult.Full);
    const stale = meta.beginAttempt(1)!;
    for (let remaining = 4; remaining >= 0; remaining--) {
      expect(meta.canPlay()).toBe(true);
      const attempt = meta.beginAttempt(1)!;
      expect(meta.finalizeLoss(stale)).toBe(false);
      expect(meta.state().lives).toBe(remaining + 1);
      expect(meta.finalizeLoss(attempt)).toBe(true);
      expect(meta.finalizeLoss(attempt)).toBe(false);
      expect(meta.clear(1)).toEqual(NO_REWARD);
      expect(finish(meta, "time", 1)).toBe(false);
      expect(meta.state().lives).toBe(remaining);
    }
    const reloaded = createMeta(store);
    expect(reloaded.canPlay()).toBe(false);
    expect(reloaded.beginAttempt(1)).toBeNull();
    expect(reloaded.buyLives()).toBe(CoinPurchaseResult.Purchased);
    expect(reloaded.buyLives()).toBe(CoinPurchaseResult.Full);
    expect(reloaded.state()).toMatchObject({ lives: 5, coins: 100 });
    const winner = reloaded.beginAttempt(1)!;
    reloaded.clear(1);
    expect(reloaded.finalizeLoss(winner)).toBe(false);
    expect(createMeta(store).state().lives).toBe(5);
  });

  it("persists purchased stock and shares one time grant per attempt with the rewarded ad", () => {
    const store = campaignStore();
    const meta = createMeta(store);
    expect(meta.catalog().filter(item => item.costCoins !== null).map(item => [item.id, item.costCoins]))
      .toEqual([["lives", 100], ["time", 100]]);
    expect(meta.buyTimeStock()).toBe(CoinPurchaseResult.Purchased);
    const done = vi.fn();
    meta.purchase("time", false, done);
    meta.purchase("time", true, done);
    expect(done.mock.calls).toEqual([[false], [true]]);
    expect(meta.buyTimeStock()).toBe(CoinPurchaseResult.InsufficientBalance);
    const play = createMeta(store);
    expect(play.state()).toMatchObject({ coins: 0, timeStock: 2 });
    const tutorial = play.beginAttempt(1)!;
    expect(play.useTimeStock(tutorial)).toBe(0);
    expect(play.buyTime()).toBe(false);
    expect(finish(play, "time", 1)).toBe(false);
    const first = play.beginAttempt(2)!;
    expect(play.useTimeStock(first)).toBe(30);
    expect(play.useTimeStock(first)).toBe(0);
    expect(finish(play, "time", 2)).toBe(false);
    const second = play.beginAttempt(2)!;
    expect(play.useTimeStock(first)).toBe(0);
    expect(finish(play, "time", 2)).toBe(true);
    expect(play.useTimeStock(second)).toBe(0);
    expect(play.finalizeLoss(second)).toBe(true);
    expect(play.buyLives()).toBe(CoinPurchaseResult.InsufficientBalance);
    expect(play.state()).toMatchObject({ lives: 4, coins: 0, timeStock: 1 });
    const third = play.beginAttempt(2)!;
    play.clear(2);
    expect(play.useTimeStock(third)).toBe(0);
    const fourth = play.beginAttempt(3)!;
    expect(play.useTimeStock(fourth)).toBe(30);
    expect(play.finalizeLoss(fourth)).toBe(true);
    expect(play.useTimeStock(play.beginAttempt(3)!)).toBe(0);
    expect(createMeta(store).state().timeStock).toBe(0);
  });
});

describe("daily rewards", () => {
  it("claims all seven configured rewards on consecutive local dates, then cycles to day 1", () => {
    const store = memoryStore({ [SAVE_KEY]: JSON.stringify({ version: 1, lives: 1 }) });
    const rewards = [
      { coins: 100, lives: 0, timeStock: 0 },
      { coins: 0, lives: 1, timeStock: 0 },
      { coins: 150, lives: 0, timeStock: 0 },
      { coins: 0, lives: 0, timeStock: 1 },
      { coins: 250, lives: 0, timeStock: 0 },
      { coins: 0, lives: 2, timeStock: 0 },
      { coins: 500, lives: 0, timeStock: 2 },
    ];
    // Includes the spring DST change when run in America/New_York.
    for (const [i, reward] of rewards.entries()) {
      const now = new Date(2026, 2, 5 + i, 23, 59).getTime();
      const nextClaimAt = new Date(2026, 2, 6 + i).getTime();
      const meta = createMeta(store, () => now);
      expect(meta.getDailyReward()).toEqual({ day: i + 1, canClaim: true, nextClaimAt: null, reward });
      expect(meta.claimDailyReward()).toEqual(reward);
      expect(meta.claimDailyReward()).toBeNull();
      const reloaded = createMeta(store, () => nextClaimAt - 1);
      expect(reloaded.getDailyReward()).toEqual({ day: i + 1, canClaim: false, nextClaimAt, reward });
      expect(reloaded.claimDailyReward()).toBeNull();
    }
    const meta = createMeta(store, () => new Date(2026, 2, 12).getTime());
    expect(meta.state()).toMatchObject({ coins: 1200, lives: 4, timeStock: 3 });
    expect(meta.getDailyReward()).toMatchObject({ day: 1, canClaim: true });
    expect(meta.claimDailyReward()).toEqual(rewards[0]);
  });

  it("resets after a missed local day and blocks claims when the clock moves back", () => {
    let now = new Date(2026, 11, 30, 23, 59).getTime();
    const meta = createMeta(memoryStore(), () => now);
    expect(meta.claimDailyReward()).toMatchObject({ coins: 100 });
    now = new Date(2026, 11, 31).getTime();
    expect(meta.getDailyReward()).toMatchObject({ day: 2, canClaim: true });
    expect(meta.claimDailyReward()).toMatchObject({ lives: 1 });
    expect(meta.state().lives).toBe(5);
    now = new Date(2026, 11, 30).getTime();
    expect(meta.claimDailyReward()).toBeNull();
    now = new Date(2027, 0, 2).getTime();
    expect(meta.getDailyReward()).toMatchObject({ day: 1, canClaim: true });
    expect(meta.claimDailyReward()).toMatchObject({ coins: 100 });
    expect(meta.state().coins).toBe(400);
  });
});

describe("booster inventory", () => {
  it("stores one-time unlock grants independently of counts and survives reloads", () => {
    const store = campaignStore();
    let meta = createMeta(store);
    expect(meta.getBoosters()).toEqual({ rocket: 0, freeze: 0, grinch: 0 });
    expect(meta.beginAttempt(4)).not.toBeNull();
    expect(meta.state().boostersUnlocked).toEqual({ rocket: false, freeze: false, grinch: false });
    meta.beginAttempt(5);
    expect(meta.getBoosters()).toEqual({ rocket: 2, freeze: 0, grinch: 0 });
    expect(meta.useBooster("rocket")).toBe(true);
    expect(meta.useBooster("rocket")).toBe(true);
    expect(meta.useBooster("rocket")).toBe(false);
    meta = createMeta(store);
    meta.beginAttempt(8);
    expect(meta.getBoosters()).toEqual({ rocket: 0, freeze: 0, grinch: 0 });
    meta.beginAttempt(9);
    expect(meta.getBoosters()).toEqual({ rocket: 0, freeze: 2, grinch: 0 });
    meta.beginAttempt(12);
    expect(meta.state().boostersUnlocked.grinch).toBe(false);
    meta.beginAttempt(13);
    expect(meta.getBoosters()).toEqual({ rocket: 0, freeze: 2, grinch: 2 });
    meta.grantBooster("rocket", 3);
    meta.grantBooster("rocket", -2);
    meta.grantBooster("rocket", 1.5);
    const snapshot = meta.getBoosters();
    snapshot.rocket = 100;
    meta.state().boostersUnlocked.freeze = false;
    expect(createMeta(store).getBoosters()).toEqual({ rocket: 3, freeze: 2, grinch: 2 });
    expect(meta.state().boostersUnlocked.freeze).toBe(true);
  });

  it("normalizes partial saves and grants each crossed unlock only after a playable start", () => {
    const store = memoryStore({ [SAVE_KEY]: JSON.stringify({
      version: 1, unlockedLevel: 12, boosters: { rocket: 0, freeze: -3, grinch: 4 },
      boostersUnlocked: { rocket: true, freeze: "true" },
    }) });
    const meta = createMeta(store);
    expect(meta.beginAttempt(13)).toBeNull();
    expect(meta.state().boostersUnlocked.grinch).toBe(false);
    expect(meta.getBoosters()).toEqual({ rocket: 0, freeze: 0, grinch: 4 });
    expect(meta.useBooster("grinch")).toBe(true);
    meta.beginAttempt(12);
    expect(meta.getBoosters()).toEqual({ rocket: 0, freeze: 2, grinch: 3 });
  });

  it.each([
    [0.399, null], [0.4, "rocket"], [0.6, "freeze"], [0.8, "grinch"], [0.999, "grinch"],
  ] as const)("selects the weighted milestone reward at %s", (sample, kind) => {
    const store = memoryStore({ [SAVE_KEY]: JSON.stringify({
      version: 1, firstClearRewarded: Array.from({ length: 15 }, (_, i) => i + 1),
    }) });
    const meta = createMeta(store);
    meta.beginAttempt(16);
    expect(meta.claimMilestone(() => NaN)).toBeNull();
    expect(meta.claimMilestone(() => sample)).toEqual({ coins: kind ? 0 : 300, booster: kind, boosterCount: kind ? 1 : 0 });
    const reloaded = createMeta(store);
    if (kind) expect(reloaded.getBoosters()[kind]).toBe(3);
    else expect(reloaded.state().coins).toBe(500);
    expect(reloaded.claimMilestone()).toBeNull();
  });

  it("renormalizes weights when only rocket is unlocked and guarantees coins with none", () => {
    for (const level of [4, 5]) {
      const store = memoryStore({ [SAVE_KEY]: JSON.stringify({
        version: 1, firstClearRewarded: Array.from({ length: 15 }, (_, i) => i + 1),
      }) });
      const meta = createMeta(store);
      meta.beginAttempt(level);
      const rng = vi.fn(() => 0.7);
      expect(meta.claimMilestone(rng)?.booster).toBe(level === 5 ? "rocket" : null);
      expect(rng).toHaveBeenCalledTimes(level === 5 ? 1 : 0);
    }
  });
});

describe("level milestones", () => {
  const reward = { coins: 300, booster: null, boosterCount: 0 };

  it("counts distinct clears and persists one claim at each threshold", () => {
    const store = memoryStore({ [SAVE_KEY]: JSON.stringify({ version: 1, lives: 2 }) });
    let meta = createMeta(store);
    for (let id = 1; id <= 14; id++) complete(meta, id);
    complete(meta, 14);
    expect(meta.getMilestoneProgress()).toEqual({
      cleared: 14, nextMilestone: 15, into: 14, span: 15, claimable: false, claimedCount: 0,
    });
    expect(meta.claimMilestone()).toBeNull();
    complete(meta, 15);
    expect(meta.getMilestoneProgress()).toMatchObject({ cleared: 15, into: 15, claimable: true });
    expect(meta.claimMilestone(() => 0)).toEqual(reward);
    expect(meta.claimMilestone()).toBeNull();
    meta = createMeta(store);
    expect(meta.claimMilestone()).toBeNull();
    expect(meta.state()).toMatchObject({ coins: 1250, lives: 2, timeStock: 0 });
    expect(meta.getMilestoneProgress()).toEqual({
      cleared: 15, nextMilestone: 30, into: 0, span: 15, claimable: false, claimedCount: 1,
    });
    for (let id = 16; id <= 30; id++) complete(meta, id);
    expect(meta.getMilestoneProgress()).toMatchObject({ cleared: 30, into: 15, claimable: true });
    expect(meta.claimMilestone(() => 0)).toEqual(reward);
    meta = createMeta(store);
    expect(meta.getMilestoneProgress()).toEqual({
      cleared: 30, nextMilestone: null, into: 0, span: 15, claimable: false, claimedCount: 2,
    });
    expect(meta.claimMilestone()).toBeNull();
    expect(meta.state()).toMatchObject({ coins: 2300, lives: 2, timeStock: 0 });
  });

  it("recovers milestone eligibility when saved claim counts exceed distinct clears", () => {
    const store = memoryStore({ [SAVE_KEY]: JSON.stringify({
      version: 1, firstClearRewarded: Array.from({ length: 14 }, (_, index) => index + 1),
      milestonesClaimed: 2,
    }) });
    const meta = createMeta(store);
    expect(meta.getMilestoneProgress()).toMatchObject({ claimedCount: 0, nextMilestone: 15 });
    complete(meta, 15);
    expect(meta.claimMilestone(() => 0)).toEqual(reward);
    expect(createMeta(store).claimMilestone()).toBeNull();
  });

  it("migrates a completed v1 campaign with both rewards still available", () => {
    const store = memoryStore({ [SAVE_KEY]: JSON.stringify({
      version: 1, coins: 75, stars: [0, ...Array(30).fill(1)], earnedDecorationPoints: 30,
    }) });
    const meta = createMeta(store);
    expect(meta.getDailyReward()).toMatchObject({ day: 1, canClaim: true });
    expect(meta.getMilestoneProgress()).toMatchObject({ cleared: 30, nextMilestone: 15, claimable: true });
    expect(meta.claimMilestone(() => 0)).toEqual(reward);
    expect(meta.getMilestoneProgress()).toMatchObject({ nextMilestone: 30, claimable: true });
    expect(meta.claimMilestone(() => 0)).toEqual(reward);
    expect(createMeta(store).state()).toMatchObject({ coins: 675, timeStock: 0, gameCompleted: true });
  });
});

describe("wheel", () => {
  const midnight = 86400000;

  it("commits a reward and daily limit before animation, including across reloads", () => {
    const store = memoryStore();
    let now = midnight - 1;
    const meta = createMeta(store, () => now);
    const rng = vi.fn(() => 0.4);
    expect(meta.wheelState()).toMatchObject({ spinning: false, spinsLeft: 1 });
    expect(meta.spin(rng)).toBe(2);
    const spinId = meta.wheelState().spinId!;
    expect(meta.wheelState()).toEqual({ spinning: true, spinsLeft: 0, spinId, prizeIndex: 2 });
    const reloaded = createMeta(store, () => now);
    expect(reloaded.state().coins).toBe(250);
    expect(reloaded.wheelState()).toMatchObject({ spinning: false, spinsLeft: 0 });
    expect(reloaded.spin(rng)).toBeNull();
    now = midnight;
    expect(meta.spin(rng)).toBeNull();
    expect(meta.finishSpin(spinId)).toBe(true);
    expect(meta.finishSpin(spinId)).toBe(false);
    expect(meta.spin(rng)).toBe(2);
    expect(meta.finishSpin(spinId)).toBe(false);
    expect(meta.finishSpin(meta.wheelState().spinId!)).toBe(true);
    expect(meta.state().coins).toBe(300);
    now = midnight - 1;
    expect(meta.spin(rng)).toBeNull();
    expect(rng).toHaveBeenCalledTimes(2);
    expect(createMeta(store, () => now).state().coins).toBe(300);
  });

  it("handles weighted boundaries, caps lives, and rejects invalid or reentrant rolls", () => {
    let now = midnight;
    const meta = createMeta(memoryStore(), () => now);
    const prizes = meta.wheelPrizes();
    expect(prizes).toHaveLength(8);
    expect(prizes.map(p => p.lives > 0)).toEqual([false, true, false, true, false, true, false, true]);
    prizes[0].coins = 0;
    expect(meta.spin(() => {
      expect(meta.spin(() => 0)).toBeNull();
      return 1;
    })).toBeNull();
    expect(() => meta.spin(() => { throw new Error("rng"); })).toThrow("rng");
    expect(meta.spin(() => 0)).toBe(0);
    expect(meta.state().coins).toBe(225);
    meta.finishSpin(meta.wheelState().spinId!);

    now += midnight;
    const attempt = meta.beginAttempt(1)!;
    meta.finalizeLoss(attempt);
    expect(meta.spin(() => 0.2)).toBe(1);
    expect(meta.state().lives).toBe(5);
    meta.finishSpin(meta.wheelState().spinId!);
    now += midnight;
    expect(meta.spin(() => 0.8)).toBe(5);
    expect(meta.state().lives).toBe(5);
    meta.finishSpin(meta.wheelState().spinId!);
    now += midnight;
    expect(meta.spin(() => 0.9)).toBe(6);
    expect(meta.state().coins).toBe(325);
  });
});

describe("profile and leaderboard", () => {
  it("persists profile edits and inserts one ranked player among marked demo rows", () => {
    const store = memoryStore();
    const meta = createMeta(store);
    expect(meta.profile()).toEqual({
      name: "Гравець", avatarIndex: 0, stars: 0, levelsCleared: 0, totalLevels: 30,
      currentLevelId: 1, gameCompleted: false,
    });
    expect(meta.setProfile("  ", 1)).toBe(false);
    expect(meta.setProfile("Марія", 3)).toBe(false);
    expect(meta.setProfile("Марія", -1)).toBe(false);
    expect(meta.setProfile(" Марія ", 2)).toBe(true);
    meta.setSettings(false, false, true);
    meta.setSettings(true, false);
    expect(meta.leaderboard().rows.at(-1)?.isPlayer).toBe(true);
    for (let id = 1; id <= 6; id++) complete(meta, id);
    const reloaded = createMeta(store);
    expect(reloaded.state().settings).toEqual({ music: true, sfx: false, reduceMotion: true, locale: null });
    expect(reloaded.profile()).toMatchObject({ name: "Марія", avatarIndex: 2, stars: 6, levelsCleared: 6, currentLevelId: 7 });
    const board = reloaded.leaderboard();
    expect(board).toMatchObject({ isDemo: true, label: "Demo leaderboard" });
    expect(board.rows).toHaveLength(16);
    expect(board.rows.map(row => row.stars)).toEqual([30, 28, 25, 23, 21, 19, 17, 15, 13, 11, 9, 7, 6, 5, 3, 1]);
    expect(board.rows.filter(row => row.isPlayer)).toEqual([
      { rank: 13, name: "Марія", avatarIndex: 2, stars: 6, levelsCleared: 6, isPlayer: true },
    ]);
  });
});
