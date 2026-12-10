import { afterEach, describe, expect, it, vi } from "vitest";
import { getLevel } from "../levels";
import { createMeta, type SaveStore } from "../meta";
import { SAVE_KEY } from "../meta/storage";
import { detectLocale, getLocale, initLocale, LANGUAGES, onLocaleChange, plural, setLocale, t } from ".";
import uk from "./locales/uk.json";

const catalogs = import.meta.glob<Record<string, string>>("./locales/*.json", { eager: true, import: "default" });
const placeholders = (value: string) => [...new Set(value.match(/\{\w+\}/g))].sort();

afterEach(async () => { await initLocale(null, [], () => {}); });

describe("localization", () => {
  it("ships all four comic captions and three controls in every locale", () => {
    const keys = ["comic.1", "comic.2", "comic.3", "comic.4", "comic.replay", "comic.skip", "comic.start"];
    for (const [file, catalog] of Object.entries(catalogs)) {
      expect(Object.keys(catalog).filter(key => key.startsWith("comic.")).sort(), file).toEqual(keys);
    }
  });

  it("ships only the supported catalogs with identical keys and placeholder names", () => {
    expect(Object.keys(catalogs).sort()).toEqual(Object.keys(LANGUAGES).map(locale => `./locales/${locale}.json`).sort());
    const keys = Object.keys(uk).sort();
    for (const [file, catalog] of Object.entries(catalogs)) {
      expect(Object.keys(catalog).sort(), file).toEqual(keys);
      for (const [key, source] of Object.entries(uk)) {
        expect(catalog[key].trim(), `${file} ${key}`).not.toBe("");
        expect(placeholders(catalog[key]), `${file} ${key}`).toEqual(placeholders(source));
        if (file !== "./locales/uk.json") expect(catalog[key], `${file} ${key}`).not.toMatch(/\p{Script=Cyrillic}/u);
      }
    }
  });

  it.each([
    [["en-US"], "en"],
    [["uk-UA"], "uk"],
    [["de-DE"], "de"],
    [["ru-RU"], "en"],
    [["ru-RU", "uk-UA"], "uk"],
    [["pt-BR"], "pt"],
    [["tr-TR"], "tr"],
    [["ja-JP", "xx"], "en"],
    [["de-AT", "uk-UA"], "de"],
    [[], "en"],
  ])("detects %j as %s", async (languages, locale) => {
    expect(detectLocale(languages)).toBe(locale);
    await initLocale(null, languages, () => {});
    expect(getLocale()).toBe(locale);
  });

  it("loads the saved locale, interpolates copy and emits only on actual changes", async () => {
    const save = vi.fn();
    const changed = vi.fn();
    const unsubscribe = onLocaleChange(changed);
    try {
      await initLocale("tr", ["uk-UA"], save);
      expect(t("game.level", { level: 7 })).toBe("Seviye 7");
      expect(t("missing.key")).toBe("missing.key");
      expect(t("common.build", { build: 7 }, "uk")).toBe("Збірка 7");
      expect(changed).toHaveBeenLastCalledWith("tr");
      expect(save).not.toHaveBeenCalled();
      expect(await setLocale("ru")).toBe(false);
      await setLocale("tr");
      expect(save).toHaveBeenLastCalledWith("tr");
      expect(changed).toHaveBeenCalledTimes(1);
      await setLocale("uk");
      expect(t("map.page", { page: 1, total: 4 })).toBe("Сторінка 1 / 4");
      expect(changed).toHaveBeenLastCalledWith("uk");
    } finally {
      unsubscribe();
    }
  });

  it("localizes leaderboard names while preserving player-entered names", async () => {
    const meta = createMeta({ getItem: () => null, setItem: () => {} });
    expect(meta.leaderboard().rows[0].name).toBe("Snowflake");
    expect(meta.leaderboard().rows.find(row => row.isPlayer)?.name).toBe("Player");
    meta.setProfile("Maria", 0);
    await setLocale("de");
    expect(meta.leaderboard().rows[0].name).toBe("Schneeflocke");
    expect(meta.leaderboard().rows.find(row => row.isPlayer)?.name).toBe("Maria");
  });

  it("resolves decoration states and campaign titles in the current language", async () => {
    const meta = createMeta({
      getItem: key => key === SAVE_KEY ? JSON.stringify({ version: 1, earnedDecorationPoints: 40, placedDecorationStage: 8 }) : null,
      setItem: () => {},
    });
    const { name } = getLevel(13);
    await setLocale("uk");
    expect(meta.decoration().completedLabel).toBe("Ялинку прикрашено!");
    expect(t(name)).toBe("Отвір у столі");

    await setLocale("de");
    expect(meta.decoration().completedLabel).toBe("Baum geschmückt!");
    expect(t("menu.treeFinished")).toBe("Baum fertig!\nJetzt Möbel");
    expect(t("menu.place", { item: t("menu.furniture.8") })).toBe("Aufstellen!\nLampenregal");
    expect(t(name)).toBe(catalogs["./locales/de.json"][name]);
    for (let id = 1; id <= 30; id++) expect(t(getLevel(id).name)).not.toBe(getLevel(id).name);
  });

  it("keeps the latest choice when an earlier lazy import finishes", async () => {
    const slow = setLocale("nl");
    const latest = setLocale("uk");
    expect(await latest).toBe(true);
    expect(await slow).toBe(false);
    expect(getLocale()).toBe("uk");
  });

  it.each([
    ["uk", [1, 2, 5, 11, 21], ["1 монета", "2 монети", "5 монет", "11 монет", "21 монета"]],
    ["pl", [1, 2, 5, 12, 22], ["1 moneta", "2 monety", "5 monet", "12 monet", "22 monety"]],
    ["en", [0, 1, 2], ["0 coins", "1 coin", "2 coins"]],
    ["tr", [1, 2], ["1 jeton", "2 jeton"]],
    ["pt", [0, 1, 2], ["0 moeda", "1 moeda", "2 moedas"]],
  ])("formats %s plural categories", async (locale, counts, expected) => {
    await setLocale(locale);
    expect(counts.map(count => plural("amount.coins", count))).toEqual(expected);
  });

  it("migrates legacy settings and persists the choice alongside other preferences", async () => {
    const records = new Map([[SAVE_KEY, JSON.stringify({
      version: 1, coins: 810, earnedDecorationPoints: 0, settings: { music: false, sfx: true },
    })]]);
    const store: SaveStore = {
      getItem: key => records.get(key) ?? null,
      setItem: (key, value) => { records.set(key, value); },
    };
    const meta = createMeta(store);
    expect(JSON.parse(records.get(SAVE_KEY)!).settings.locale).toBeNull();
    await initLocale(meta.state().settings.locale, ["ru-RU", "pt-BR"], locale => meta.setLocale(locale));
    expect(getLocale()).toBe("pt");
    expect(meta.state().settings.locale).toBeNull();
    await setLocale("fr");
    meta.setSettings(false, false, true);
    const reloaded = createMeta(store).state();
    expect(reloaded.coins).toBe(810);
    expect(reloaded.settings).toEqual({ locale: "fr", music: false, sfx: false, reduceMotion: true });
    await initLocale(reloaded.settings.locale, ["uk-UA"], () => {});
    expect(getLocale()).toBe("fr");
  });
});
