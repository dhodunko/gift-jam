# Шпаргалка для команди (людина → PR за 5 кроків)

0. Один раз: прийняти запрошення в репо (лист від GitHub), `git clone <repo>`, `npm ci`.
1. Взяти Issue, де ти assignee (або написати в канал, що береш). Номер Issue — у назву гілки.
2. `git switch main && git pull && git switch -c area/<Зона>/<коротко>-<#issue>`
3. У своєму Codex/ChatGPT: встав `docs/prompts/area-agent.md`, заміни `<Area>`, `<Issue>`, шлях до репо.
   Агент працює лише у твоїй папці (див. таблицю зон в AGENTS.md).
4. Перевір локально: `npm run dev` (подивитись у браузері) і `npm test && npm run build`.
5. `git push -u origin HEAD` → відкрити PR. Заголовок — одне речення для тестера (піде в Slack).
   У тілі: `Closes #<issue>`, що перевірив і результат.
Конфлікт? `git pull origin main` у своїй гілці, розв'язати (або попросити агента), знову п.4.
Баг на живому білді → кнопка «Завести баг» у пості білда в Slack.
Баланс: якщо тебе тегнули в Issue `[Balance]` — подивись і напиши `ok r<N>` або що не так.
Мерджить лише Lead. Не чіпай `src/shared`, `package.json`, `.github` — для цього Issue `[To:Lead]`.
