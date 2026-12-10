# Bootstrap prompt for Lead (10:10, after mechanic + stack are fixed)

Create the game repo skeleton. Do not write gameplay yet.
1. Public repo on the captain's personal GitHub; add Stas and Yehor as collaborators.
2. Copy from the prep folder: AGENTS.md, CLAUDE.md (`@AGENTS.md`), docs/CODEX_HANDOFF.md,
   docs/SLACK_FORMATS.md, docs/CHEATSHEET.md, docs/prompts/*, .github/ISSUE_TEMPLATE/*.
   Create STATUS.md (with the jury checklist), DECISIONS.md, docs/GDD.md (idea in 10 lines).
3. Minimal app for the chosen stack showing the game title and build number
   (`import.meta.env` / injected `GITHUB_RUN_NUMBER`). Commit the lockfile.
   Pin the Node version (`.nvmrc` + same version in CI).
4. Set the build base path to `/<repo>/` so JS and assets load on Pages.
5. `.github/workflows/ci.yml`: on PR → install, test, build. On push to main → build, deploy to Pages
   (Settings → Pages → Source: GitHub Actions), then a SEPARATE step posting to Slack with
   `SLACK_WEBHOOK_URL`, `continue-on-error: true`, text = build number, live URL, squash commit title,
   "report bug" link (format in docs/SLACK_FORMATS.md).
6. Push, wait for the deploy, open the live URL in a fresh incognito context at 390x844:
   title renders, one asset (logo/png) loads with HTTP 200, no console errors.
7. Fill AGENTS.md "Stack and commands" and CODEX_HANDOFF "Fill in tomorrow". Report in 5 lines.
