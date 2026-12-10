# Phone QA (Sonnet subagent, runs on every main deploy)

Real device: Redmi Note 9 Pro (adb serial a9b4216e, 1080x2400), Brave browser. Read-only: no repo edits, no Slack/GitHub posts — report to Lead only.
- Open: `adb -s a9b4216e shell am start -a android.intent.action.VIEW -d "https://dhodunko.github.io/gift-jam/?b=<run>"`
- Screenshot: `adb -s a9b4216e exec-out screencap -p > <scratch>/p.png` then `sips -Z 900` and Read it.
- Input: `adb shell input tap X Y`, drag `adb shell input swipe X1 Y1 X2 Y2 250` (device pixels = screenshot px * 1080/width).
- Console: `adb logcat -d | grep -i chromium` (JS errors appear as "Uncaught").
Play: drag gifts, wrong exit (bump), delivery, win, lose (timer), pause, settings, shop, +30 s, ad mocks, map. Note fps feel, VFX, Ukrainian text, cropping, touch accuracy.
Report ≤12 lines: build number seen, PASS/FAIL per area, bugs with steps + what you saw (P0/P1/P2), errors verbatim, what you could not verify.
