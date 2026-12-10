# Gift Jam — GDD (short)

Full version: `docs/GDD.html`. Decisions: `DECISIONS.md`. Sketches: `docs/sketches/`.

1. Santa's workshop: gifts got mixed up on a grid table; elves wait at conveyors on the edges.
2. Drag a gift horizontally or vertically; it slides until it hits something. No rotation, no diagonals.
3. Each conveyor has a colour (+ symbol for colour-blind players) and a width of 1 or 2 cells.
4. A gift exits only through a conveyor of its colour and only if it is not wider than the conveyor; a foreign exit is a wall.
5. Win: all gifts delivered. Lose: timer runs out. Level 1 has no timer and is an interactive tutorial.
6. Boards may have holes, cut corners, L/plus shapes or two separate parts.
7. 30 levels with a growing difficulty curve; every level is proven solvable by the solver.
8. Economy: 200 coins at start, +50 coins and 1 star for the first clear, +30 s costs 100 coins or a rewarded ad. Decision #33 sets each campaign countdown, including twists, to 65% of its previous value, rounded to whole seconds. Timed routes of three or more moves have a 22 s minimum, and shorter timed routes have a 14 s minimum.
9. Monetization mock: rewarded, interstitial, shop (coin packs, starter pack, No Ads). No real payments.
10. Juicy feedback: highlight, bump, sparkles + bell on delivery, celebration on clear. Ukrainian UI, portrait phone first.
