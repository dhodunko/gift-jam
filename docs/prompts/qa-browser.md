# Browser QA (Codex gpt-6.2-sol, runs on every main deploy)

Test https://dhodunko.github.io/gift-jam/?b=<run> in desktop Chromium (headless Brave via puppeteer-core in the scratch dir, executablePath "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser").
Viewports: 1280x800 and 1920x1080 (desktop, mouse), plus a cold-load check: transfer size, number of requests, time to first frame. Collect console errors and non-200 responses.
Play with mouse drags on the canvas: deliveries, wrong exit, win, lose, pause, settings, shop, ad mocks, map; keyboard focus/tab switch pauses the timer. Save screenshots to the scratch dir.
Read-only for the repo: do not edit, commit or post anywhere. Print ≤12 lines: build number, PASS/FAIL per area, bugs with steps (P0/P1/P2), errors verbatim, what was not verified.
