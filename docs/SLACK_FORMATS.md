# Slack: формати, webhook, нагадування

**Кожне повідомлення агента починається з `Агент (<роль>): `** — Lead, CI, QA, Balance, Jury.
Усе українською. Без підписів і атрибуції («Generated with…» тощо). Пости людей — без префікса.

## Webhook (зробити сьогодні, робиш ти)
1. https://api.slack.com/apps → Create New App → From scratch → назва `team5-bot`, наш воркспейс.
2. Incoming Webhooks → On → Add New Webhook to Workspace → обрати канал команди.
   Якщо Slack просить схвалення адміна — це блокер, тоді план Б: пости готує Lead, ти копіюєш.
3. Скопіювати URL. Зберегти локально: `~/.config/hackathon/slack_webhook` (chmod 600). **Не в репо, не в чат.**
4. Завтра: той самий URL → GitHub repo → Settings → Secrets → Actions → `SLACK_WEBHOOK_URL`.
5. Перевірка (запустиш сам або Lead): має вивести `ok` і `HTTP 200`, а пост — з'явитися в каналі.
```bash
curl -sS -w '\nHTTP %{http_code}\n' -X POST -H 'Content-type: application/json' --data '{"text":"Агент (CI): team5-bot на зв'"'"'язку ✅"}' "$(cat ~/.config/hackathon/slack_webhook)"
```
6. У CI пост — окремий крок **після** деплою, лише на `main`; його збій не валить деплой.
   Slack не відповідає → Lead дає готовий текст, ти копіюєш вручну.

## Bot token (читання й редагування, для Lead)
- Файл `~/.config/hackathon/slack_bot_token` (600), **не в репо, не в чат**. Канал `#hackathon-team5` = `C0CQSQLE0LF`.
- Scopes: `groups:history` (історія й треди), `reactions:read`, `chat:write`, `incoming-webhook`. Бот має бути учасником каналу (`/invite @team5-bot` — зроблено).
- Пости через webhook редагувати не можна; те, що треба буде правити, Lead шле через `chat.postMessage` і зберігає `ts`.

## Рішення / задача на підтвердження (шле Lead, один пост = одна задача)
```
Агент (Lead): 🗳 Рішення #3: <одне речення, що робимо>
Деталі й питання — у тред. ✅ так · ❌ ні (причину в тред) · 🤔 питання
```
Прийнято, коли ✅ від усіх трьох → Lead відповідає в треді «Прийнято → в роботу, Issue #N» і пише в `DECISIONS.md`.

## Пост білда (шле CI після деплою)
```
Агент (CI): 🟢 Build #23 · 14:12 · <live URL|грати>
Add lose popup with rewarded +5 moves   ← заголовок squash-коміту (як є, англійською)
Потикати: рівень 12, кнопка «+5 ходів»
🐞 <https://github.com/<owner>/<repo>/issues/new?template=bug.md&title=%5BBug%5D%20%23%3Cbuild%3E%20|Завести баг>  · тред — лише обговорення
```
FAIL деплою: `Агент (CI): 🔴 Build #24 не задеплоївся · <run link>` (живий URL лишається на #23).

## QA-smoke (шле Lead після перевірки)
`Агент (QA): ✅ Smoke #23: меню → рівень 1 → перемога/поразка ок, консоль чиста, 390×844 ок`
або `Агент (QA): ❌ Smoke #23: <що зламано> → Issue #41 (P0)`

## Питання з балансу (шле Lead)
```
Агент (Balance): ⚖️ Баланс r1, рівні 12–14 (власник рівнів @…): 9 з 10 прогонів програно на 14, бракує ~4 ходів.
Пропозиція: 14: ходи 18 → 22; 12–13 без змін. Підтвердження: коментар `ok r1` в <Issue #52>
```
Без відповіді 15 хв → одне нагадування з тегом; далі вирішує капітан. Без `ok` на поточну редакцію не змінюємо.

## Статус (раз на годину, scheduled task Claude, з `STATUS.md`)
`Агент (Lead): ⏱ 14:00 · до здачі 3 год · Зроблено: … · В роботі: … · Блокери: … · Наступне: …`

## /remind (вставити в канал команди; час — Київ; це твої нагадування, тому без префікса)
```
/remind #hackathon-team5 "🎯 10:10 — механіка, стек і ролі зафіксовані?" at 10:10 on December 10
/remind #hackathon-team5 "📱 10:30 — живий URL відкривається з телефону?" at 10:30 on December 10
/remind #hackathon-team5 "⏰ 11:30 — скетчі й текст заявки готові" at 11:30 on December 10
/remind #hackathon-team5 "🚨 11:45 — капітан постить ідею + скетчі в #hackathon" at 11:45 on December 10
/remind #hackathon-team5 "🧊 15:30 — FEATURE FREEZE: лише баги, полірування, рівні, звук" at 15:30 on December 10
/remind #hackathon-team5 "📌 16:15 — фіксуємо останній білд зі smoke PASS (точка відкату)" at 16:15 on December 10
/remind #hackathon-team5 "🚀 16:30 — фінальний деплой + повний smoke" at 16:30 on December 10
/remind #hackathon-team5 "✅ 16:45 — лінк перевірено з іншого пристрою; капітан постить у #hackathon" at 16:45 on December 10
```
