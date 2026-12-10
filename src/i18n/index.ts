import en from "./locales/en.json";
import uk from "./locales/uk.json";

export const LANGUAGES = {
  uk: uk["language.uk"], en: "English", de: "Deutsch", fr: "Français", es: "Español",
  pt: "Português", it: "Italiano", pl: "Polski", tr: "Türkçe", nl: "Nederlands",
} as const;

export type Locale = keyof typeof LANGUAGES;
type Params = Record<string, string | number>;
type Catalog = Record<string, string>;

const loaders = {
  de: () => import("./locales/de.json"),
  fr: () => import("./locales/fr.json"),
  es: () => import("./locales/es.json"),
  pt: () => import("./locales/pt.json"),
  it: () => import("./locales/it.json"),
  pl: () => import("./locales/pl.json"),
  tr: () => import("./locales/tr.json"),
  nl: () => import("./locales/nl.json"),
};

const catalogs: Partial<Record<Locale, Catalog>> = { en, uk };
const intlLocale = (value: Locale) => value === "pt" ? "pt-BR" : value;
let locale: Locale = "en";
let numbers = new Intl.NumberFormat(locale);
let plurals = new Intl.PluralRules(locale);
let request = 0;
let persist: ((locale: Locale) => void) | undefined;
const changes = new EventTarget();

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(LANGUAGES, value);
}

export function detectLocale(languages: readonly string[]): Locale {
  for (const language of languages) {
    const primary = language.toLowerCase().split("-")[0];
    if (isLocale(primary)) return primary;
  }
  return "en";
}

export function getLocale(): Locale { return locale; }

export function onLocaleChange(listener: (locale: Locale) => void): () => void {
  const handle = () => listener(locale);
  changes.addEventListener("change", handle);
  return () => changes.removeEventListener("change", handle);
}

async function applyLocale(next: Locale, save: boolean): Promise<boolean> {
  const id = ++request;
  if (next !== "en" && next !== "uk" && !catalogs[next]) {
    try {
      catalogs[next] = (await loaders[next]()).default;
    } catch {
      return false;
    }
  }
  if (id !== request) return false;
  if (save) persist?.(next);
  if (locale === next) return true;
  locale = next;
  numbers = new Intl.NumberFormat(intlLocale(next));
  plurals = new Intl.PluralRules(intlLocale(next));
  changes.dispatchEvent(new Event("change"));
  return true;
}

export function initLocale(saved: unknown, languages: readonly string[], save: (locale: Locale) => void): Promise<boolean> {
  persist = save;
  return applyLocale(isLocale(saved) ? saved : detectLocale(languages), false);
}

export function setLocale(next: string): Promise<boolean> {
  return isLocale(next) ? applyLocale(next, true) : Promise.resolve(false);
}

export function t(key: string, params: Params = {}, language = locale): string {
  for (const catalog of [catalogs[language], en, uk]) {
    if (catalog && Object.prototype.hasOwnProperty.call(catalog, key)) {
      return (catalog as Catalog)[key].replace(/\{(\w+)\}/g, (token, name: string) =>
        Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : token);
    }
  }
  return key;
}

export function formatNumber(value: number): string { return numbers.format(value); }

type PluralBase<Key> = Key extends `${infer Base}.one` ? Base : never;
type PluralKey = PluralBase<keyof typeof uk>;

export function plural(key: PluralKey, count: number, params: Params = {}): string {
  const category = plurals.select(count);
  const form = locale === "uk" || locale === "pl"
    ? (category === "one" || category === "few" ? category : "many")
    : category === "one" ? "one" : "other";
  return t(`${key}.${form}`, { ...params, count: formatNumber(count) });
}

export function coinAmount(count: number): string { return plural("amount.coins", count); }

export const SYSTEM_FONT = "Arial, system-ui, sans-serif";
