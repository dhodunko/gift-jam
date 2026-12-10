import { describe, expect, it, vi } from "vitest";
import { createMeta, type Meta, type SaveStore } from "./index";

const SAVE_KEY = "gift-jam/save/v1";
const INTERSTITIAL_KEY = "gift-jam/interstitial/v1";
const NO_REWARD = { coins: 0, stars: 0, canDouble: false };
const FIRST_REWARD = { coins: 50, stars: 1, canDouble: true };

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

function complete(meta: Meta, levelId: number) {
  meta.beginAttempt(levelId);
  return meta.clear(levelId);
}

function finish(meta: Meta, placement: string, levelId: number, completed = true) {
  const done = vi.fn();
  meta.finishAd(placement, levelId, 0, completed, done);
  expect(done).toHaveBeenCalledTimes(1);
  return done.mock.calls[0][0];
}

describe("save", () => {
  it("starts fresh and persists committed progress and settings", () => {
    const store = memoryStore();
    const meta = createMeta(store);
    expect(meta.state()).toEqual({
      version: 1,
      unlockedLevel: 1,
      stars: Array(31).fill(0),
      coins: 200,
      noAds: false,
      starterPackBought: false,
      settings: { music: true, sfx: true },
      firstClearRewarded: [],
    });

    expect(complete(meta, 1)).toEqual(FIRST_REWARD);
    expect(createMeta(store).state()).toEqual(meta.state());
    meta.setSettings(false, true);
    const reloaded = createMeta(store);
    expect(reloaded.state()).toEqual(meta.state());
    expect(reloaded.state().settings).toEqual({ music: false, sfx: true });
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
    for (let id = 1; id <= 6; id++) complete(meta, id);
    expect(meta.beginInterstitial(6, 0)).toBe(true);
    expect(meta.state().coins).toBe(500);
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
    expect(complete(meta, 6)).toEqual(FIRST_REWARD);
    expect(meta.beginInterstitial(6, 0)).toBe(true);
    expect(meta.beginInterstitial(6, 180000)).toBe(false);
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
    const catalog = meta.catalog();
    catalog[0].coins = 0;
    catalog.pop();
    expect(meta.state()).toMatchObject({
      coins: 250, firstClearRewarded: [1], settings: { music: true },
    });
    expect(meta.state().stars[1]).toBe(1);
    expect(meta.catalog().map(item => item.coins)).toEqual([100, 300, 500, 0]);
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

  it("charges 100 per paid grant in an active uncleared attempt", () => {
    const store = campaignStore();
    const meta = createMeta(store);
    expect(meta.buyTime()).toBe(false);
    meta.beginAttempt(2);
    expect(meta.buyTime()).toBe(true);
    expect(meta.canAd("time", 2, 0)).toBe(true);
    expect(meta.buyTime()).toBe(true);
    expect(meta.state().coins).toBe(0);
    expect(meta.buyTime()).toBe(false);
    expect(meta.clear(2)).toEqual(FIRST_REWARD);
    expect(createMeta(store).state().coins).toBe(50);
    meta.purchase("coinsSmall", true, vi.fn());
    expect(meta.buyTime()).toBe(false);
    expect(createMeta(store).state().coins).toBe(150);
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

    expect(meta.catalog().map(item => item.id)).toEqual(["coinsSmall", "coinsLarge", "starter", "noAds"]);
    purchase("coinsSmall", false, false, 200);
    purchase("starter", false, false, 200);
    purchase("noAds", false, false, 200);
    purchase("coinsSmall", true, true, 300);
    purchase("coinsSmall", true, true, 400);
    purchase("coinsLarge", true, true, 700);
    purchase("coinsLarge", true, true, 1000);
    purchase("bonus", true, false, 1000);
    purchase("starter", true, true, 1500);
    purchase("starter", true, false, 1500);
    purchase("noAds", true, true, 1500);
    purchase("noAds", true, false, 1500);
    const reloaded = createMeta(store);
    expect(reloaded.state()).toMatchObject({ coins: 1500, starterPackBought: true, noAds: true });
    const done = vi.fn();
    reloaded.purchase("starter", true, done);
    reloaded.purchase("noAds", true, done);
    expect(done.mock.calls).toEqual([[false], [false]]);
  });
});

describe("rewarded ads", () => {
  it("allows rewarded time once per attempt, independently of paid time", () => {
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
    expect(meta.buyTime()).toBe(true);
    meta.beginAttempt(2);
    expect(finish(meta, "time", 2)).toBe(true);
    expect(meta.clear(2)).toEqual(FIRST_REWARD);
    expect(finish(meta, "time", 2)).toBe(false);
    expect(createMeta(store).state().coins).toBe(150);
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
  it.each([false, true])("paces prompts across nine 30-second wins (consent: %s)", consent => {
    const store = memoryStore({ [SAVE_KEY]: JSON.stringify({ version: 1, unlockedLevel: 6 }) });
    const prompts: number[] = [];
    for (let levelId = 6; levelId <= 14; levelId++) {
      const meta = createMeta(store);
      const now = (levelId - 5) * 30000;
      expect(complete(meta, levelId)).toEqual(FIRST_REWARD);
      if (!meta.offerInterstitial(levelId, now)) continue;
      prompts.push(levelId);
      if (consent) expect(meta.beginInterstitial(levelId, now)).toBe(true);
    }
    expect(prompts).toEqual([6, 12]);
    if (!consent) expect(store.getItem(INTERSTITIAL_KEY)).toBeNull();
  });

  it("requires a completed transition between levels 6 and 29", () => {
    const meta = createMeta(campaignStore());
    expect(complete(meta, 5)).toEqual(FIRST_REWARD);
    expect(meta.canAd("interstitial", 5, 0)).toBe(false);
    meta.beginAttempt(6);
    expect(meta.beginInterstitial(6, 0)).toBe(false);
    meta.clear(6);
    expect(meta.canAd("interstitial", 5, 0)).toBe(false);
    expect(meta.canAd("interstitial", 6, 0)).toBe(true);
    complete(meta, 29);
    expect(meta.canAd("interstitial", 29, 0)).toBe(true);
    complete(meta, 30);
    expect(meta.canAd("interstitial", 30, 0)).toBe(false);
  });

  it("enforces the level gap and time interval independently across reloads", () => {
    const store = campaignStore();
    const meta = createMeta(store);
    complete(meta, 6);
    expect(meta.beginInterstitial(6, 1000)).toBe(true);
    const reloaded = createMeta(store);
    expect(complete(reloaded, 6)).toEqual(NO_REWARD);
    expect(reloaded.canAd("interstitial", 6, 181000)).toBe(false);
    complete(reloaded, 8);
    expect(reloaded.canAd("interstitial", 8, 181000)).toBe(false);
    expect(reloaded.beginInterstitial(8, 181000)).toBe(false);
    complete(reloaded, 9);
    expect(reloaded.beginInterstitial(9, 180999)).toBe(false);
    expect(reloaded.canAd("interstitial", 9, 181000)).toBe(true);
    expect(reloaded.beginInterstitial(9, 181000)).toBe(true);
    expect(reloaded.beginInterstitial(9, 361000)).toBe(false);
    expect(JSON.parse(store.getItem(INTERSTITIAL_KEY)!)).toEqual({
      version: 1, levelId: 9, shownAtMs: 181000,
    });
  });

  it("keeps declines out of impression history and records an early-closed showing", () => {
    const store = campaignStore();
    const meta = createMeta(store);
    complete(meta, 6);
    expect(meta.offerInterstitial(6, 0)).toBe(true);
    expect(store.getItem(INTERSTITIAL_KEY)).toBeNull();
    const reloaded = createMeta(store);
    complete(reloaded, 8);
    expect(reloaded.offerInterstitial(8, 180000)).toBe(false);
    complete(reloaded, 9);
    expect(reloaded.offerInterstitial(9, 180000)).toBe(true);
    expect(reloaded.beginInterstitial(9, 181000)).toBe(true);
    expect(finish(reloaded, "interstitial", 9, false)).toBe(false);
    expect(finish(reloaded, "interstitial", 9)).toBe(false);
    expect(reloaded.canAd("interstitial", 9, 361000)).toBe(false);
    const afterClose = createMeta(store);
    complete(afterClose, 12);
    expect(afterClose.offerInterstitial(12, 360999)).toBe(false);
    expect(afterClose.offerInterstitial(12, 361000)).toBe(true);
  });

  it("suppresses only the attempt with a completed rewarded ad", () => {
    const meta = createMeta(campaignStore());
    meta.beginAttempt(6);
    expect(finish(meta, "time", 6)).toBe(true);
    meta.clear(6);
    expect(meta.beginInterstitial(6, 0)).toBe(false);
    complete(meta, 6);
    expect(meta.canAd("interstitial", 6, 0)).toBe(true);

    meta.beginAttempt(7);
    expect(finish(meta, "time", 7, false)).toBe(false);
    meta.clear(7);
    expect(finish(meta, "double", 7, false)).toBe(false);
    expect(meta.canAd("interstitial", 7, 0)).toBe(true);
    expect(finish(meta, "double", 7)).toBe(true);
    expect(meta.beginInterstitial(7, 0)).toBe(false);
    complete(meta, 7);
    expect(meta.canAd("interstitial", 7, 0)).toBe(true);
  });

  it("rechecks No Ads at consent and still allows both rewarded placements", () => {
    const store = campaignStore();
    const meta = createMeta(store);
    complete(meta, 6);
    expect(meta.canAd("interstitial", 6, 0)).toBe(true);
    meta.purchase("noAds", true, vi.fn());
    expect(meta.beginInterstitial(6, 0)).toBe(false);
    expect(finish(meta, "double", 6)).toBe(true);
    const reloaded = createMeta(store);
    reloaded.beginAttempt(7);
    expect(finish(reloaded, "time", 7)).toBe(true);
    expect(complete(reloaded, 8)).toEqual(FIRST_REWARD);
    expect(reloaded.canAd("interstitial", 8, 0)).toBe(false);
    expect(reloaded.state().coins).toBe(350);
  });
});
