# Localization

- `t("namespace.key", { name })` replaces `{name}` with a string or number. Lookups follow the active language, English, Ukrainian, then the key.
- `plural("amount.coins", count)` uses `Intl.PluralRules` and supplies a formatted `{count}`. Add `.one`, `.few`, `.many`, and `.other` keys in every catalog. Ukrainian and Polish use one/few/many, and other languages use one/other.
- `getLocale()`, `await setLocale(code)`, and `onLocaleChange(listener)` expose the current language, apply a loaded catalog, and subscribe to changes. The subscription returns a cleanup function.
- `initLocale` takes the saved choice and browser language preferences. A v1 save with `settings.locale: null` follows the browser. Only an explicit choice is saved.
- Add flat namespaced keys to `locales/uk.json` first and add the same keys and parameter names to all other JSON catalogs. Keep button copy short and use `fitText(text, width, minSize)` for fixed-width text. Use system fonts for all scripts.
- English and Ukrainian load with the game. Other catalogs load when selected or detected. The settings dialog closes and restarts its scene after a successful change.
- Campaign name keys follow level IDs and the level generator uses their Ukrainian values for its JSON export. `menu.*`, `daily.*`, `milestone.*`, and `reward.claim*` are available for the follow-up; MenuScene, menuTree, and the reward modals will get their call sites there.

Run `npm test` and `npm run build` after editing catalogs.
