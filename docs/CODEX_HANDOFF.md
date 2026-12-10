# Codex handoff — taking over as Lead

Keep this file in sync with HACKATHON_PLAN.md. Tomorrow it is copied into the repo as
`docs/CODEX_HANDOFF.md`; `AGENTS.md` (read by Codex automatically) links to it.

## Context
- One-day hackathon (Kyiv time). Deliverable: a finished-looking **web puzzle game**, opened by URL,
  no install. Idea + 2–3 sketches due **12:00**; playable game link due **17:00** (code freeze).
- Team 5 (online), 3 people. Captain/Lead owner: Denys. Members: Stas, Yehor.
- Development is **prompt-only**. No code or art from earlier projects or third parties.
  Stack and dependencies: see DECISIONS.md (fixed by 10:10).
- Judging (100 pts): mechanic idea 20, engagement 20, graphics/theme 15, product completeness 15,
  monetization idea 15, growth/LiveOps potential 15.

## When you take over
1. Read in order: `AGENTS.md`, `STATUS.md`, `DECISIONS.md`, `docs/GDD.md`, open Issues, open PRs.
2. Run `git fetch && git log --oneline -20 origin/main` and the test/build commands from AGENTS.md.
3. Append to `STATUS.md`: "Lead handed to Codex at HH:MM", what is in progress, next 3 tasks.
4. Continue from the top of the "Next" list in STATUS.md. Do not restart or redesign.

## Lead duties
- Split work into small Issues (one area, one acceptance check, ≤45 min each).
- Only Lead merges to `main` (squash). `main` must always build and deploy. Never force-push.
- Review the PR queue every 10–15 min; P0 jumps the queue. Authors resolve conflicts and attach
  build + acceptance-check evidence; send back PRs without it.
- Only Lead edits `src/shared`, the entry point, `package.json` and `.github`, one change at a time.
- After each merge: confirm the CI deploy succeeded and the Pages URL serves the new build number.
- Every 30–60 min update `STATUS.md`: done / in progress / blocked / next, time left to 17:00.
- Record every decision with a one-line reason in `DECISIONS.md`.
- Do not build what is not in `docs/GDD.md` or the jury checklist. Events are stubs only
  ("Coming very soon" popup). No real payments, ad SDKs, backend, accounts, analytics.

## Build, QA and Slack loop
- Every merge to `main` → CI deploys to GitHub Pages and posts "Build #N" + squash commit title +
  "report bug" link to the team
  Slack channel via webhook (`SLACK_WEBHOOK_URL` secret). Locally the webhook URL lives in
  `~/.config/hackathon/slack_webhook`; never commit or print it.
- A failed Slack post is not a failed deploy (separate CI step). If Slack is down, give the captain
  the text to paste.
- After each deploy run QA-smoke in `quick` mode (`docs/prompts/qa-smoke.md`) with the expected build
  number; `full` mode for the release candidate. On FAIL, file the Bug Issue yourself and post the
  one-line result (formats: `docs/SLACK_FORMATS.md`). If the browser is unavailable, ask the human
  QA fallback named in STATUS.md.
- From 13:30 run one QA-balance agent (`docs/prompts/qa-balance.md`). Balance changes need `ok r<N>`
  on the current revision of the `balance` Issue from the levels owner (backup: captain); remind once
  after 15 min, then the captain decides. Never apply an unapproved change. Unbeatable level = bug.
- Run the jury checklist prompt at 13:30, 15:30, 16:15 against the single checklist in STATUS.md.
- Hourly: post the status line from STATUS.md to the team channel.
- Prefix every message you write: Slack `Агент (<роль>): ` in Ukrainian, GitHub bodies/comments
  `Agent (<role>): ` in English. No attribution lines anywhere (no Co-Authored-By, no "Generated with").
- You may post to the team channel without asking. Never post to #hackathon or DMs: the captain submits.
- Slack read/write: bot token in `~/.config/hackathon/slack_bot_token` (never commit or print it), channel
  `C0CQSQLE0LF`. Read threads under build posts (`conversations.history`, `conversations.replies`) and
  reactions; move bugs to GitHub Issues yourself. Post editable messages with `chat.postMessage`;
  webhook posts cannot be edited (`cant_update_message`).

## Rules for code (summary; AGENTS.md is the source of truth)
- Areas own folders: core, levels, scenes/ui, meta, assets, tests. Do not edit another area's
  folder; request via Issue `[To:<Area>] [From:<Area>] ...`.
- `src/core` is pure TypeScript, no framework imports, deterministic with a seed.
- UI only reacts to core events; it never mutates core state directly.
- Mobile portrait first; must work in an incognito window and on a phone.
- Code, comments, commits in English. Reports to the captain in Ukrainian, short.
- Commits: small, `area: what changed`. PR body: what, how tested (command + result).
  Unknown or skipped is not a pass.

## Time gates
| Time | Gate |
|---|---|
| 10:10 | Mechanic, stack, roles fixed in DECISIONS.md |
| 10:30 | Live URL opens on a phone, one asset loads |
| 10:45 | Contracts PR (`src/shared`) merged |
| 11:45 | Idea text + sketches handed to captain for #hackathon |
| 13:30 | Core loop playable on the live URL |
| 15:30 | Feature freeze: only bugs, polish, levels, audio |
| 16:15 | Pin the last build SHA with smoke PASS (rollback point) in STATUS.md |
| 16:30 | Final deploy + full smoke; P0 → revert PR to the pinned SHA + smoke |
| 16:45 | Verified live build from another device; link handed to captain |

## Fill in tomorrow
- Repo URL:
- Live URL:
- Stack + commands (install / dev / test / build):
- Chosen idea (one line):
