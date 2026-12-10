# Decision #46 level timers

The second cut applies to the rounded timers from PR #45. Levels 1–5 keep
their onboarding timers, including the untimed tutorial. Levels 6–24 use
0.80, and levels 25–30 use 0.78, 0.76, 0.74, 0.72, 0.70 and 0.70 respectively.
All timed levels clear both the 12 s floor and the estimate of 1.3 s per
optimal move plus 4 s without clamping.

L30 gives 50 s for 11 optimal moves (4.545 s per move), just below L29's
41 s for 9 moves (4.556 s per move). Adding one second to L30 would reverse
that ordering. Layouts and optimal routes stay the same.

| Level | Before → after (s) | Level | Before → after (s) | Level | Before → after (s) |
| ---: | :--- | ---: | :--- | ---: | :--- |
| 1 | 0 → 0 | 11 | 42 → 34 | 21 | 59 → 47 |
| 2 | 26 → 26 | 12 | 47 → 38 | 22 | 59 → 47 |
| 3 | 26 → 26 | 13 | 53 → 42 | 23 | 59 → 47 |
| 4 | 30 → 30 | 14 | 53 → 42 | 24 | 59 → 47 |
| 5 | 36 → 36 | 15 | 65 → 52 | 25 | 83 → 65 |
| 6 | 36 → 29 | 16 | 53 → 42 | 26 | 59 → 45 |
| 7 | 36 → 29 | 17 | 47 → 38 | 27 | 59 → 44 |
| 8 | 42 → 34 | 18 | 47 → 38 | 28 | 71 → 51 |
| 9 | 47 → 38 | 19 | 47 → 38 | 29 | 59 → 41 |
| 10 | 53 → 42 | 20 | 65 → 52 | 30 | 71 → 50 |
